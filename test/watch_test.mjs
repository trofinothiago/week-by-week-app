// Tests 006 (the weather warnings and the morning check) on a local Postgres (PGlite), on top of 001, 002, 003 and 005.
// The network, the scheduler and the push service are stand-ins: nothing leaves this computer.
// usage: node test/watch_test.mjs supabase/001_base.sql supabase/002_rory_answers.sql supabase/003_notifications.sql supabase/005_closed_years.sql supabase/006_watch.sql
import { PGlite } from '@electric-sql/pglite';
import fs from 'fs';

const db = new PGlite();
const T = '11111111-1111-1111-1111-111111111111', R = '22222222-2222-2222-2222-222222222222';
await db.exec(`
  create role anon nologin; create role authenticated nologin; create role service_role nologin;
  create schema auth; grant usage on schema auth to anon, authenticated, service_role;
  create table auth.users (id uuid primary key, email text);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant execute on function auth.uid() to anon, authenticated, service_role;
  grant usage on schema public to anon, authenticated, service_role;
  create publication supabase_realtime;
  create schema cron; create table cron.job (jobname text, schedule text, command text); create table cron.job_run_details (end_time timestamptz);
  create function cron.schedule(a text, b text, c text) returns bigint language sql as $$ insert into cron.job values (a, b, c) returning 1::bigint $$;
  create schema net; create table net._http_response (id bigint, status_code int, content text, error_msg text); create table net.asked (id bigint generated always as identity, url text);
  create function net.http_get(url text, timeout_milliseconds int default 5000) returns bigint language sql as $$ insert into net.asked (url) values (url) returning id $$;
`);
for (const f of process.argv.slice(2)) await db.exec(fs.readFileSync(f, 'utf8'));
await db.exec(`insert into auth.users values ('${T}', 't@x'), ('${R}', 'r@x'); insert into public.members values ('${T}', 'editor', 'Thiago'), ('${R}', 'viewer', 'Rory');
  insert into public.push_devices (endpoint, user_id, p256dh, auth) values ('https://web.push.apple.com/t', '${T}', '${'B'.repeat(87)}', '${'a'.repeat(22)}'), ('https://web.push.apple.com/r', '${R}', '${'B'.repeat(87)}', '${'a'.repeat(22)}');`);

let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => { cond ? pass++ : fail++; console.log((cond ? 'PASS ' : 'FAIL ') + name + (cond ? '' : '  ' + (typeof extra === 'string' ? extra : JSON.stringify(extra)))); };
const sys = async (q, p) => (await db.query(q, p)).rows;
const doc = async id => ((await sys(`select data, updated_at from docs where coll = 'config' and id = $1`, [id]))[0] || {});
const box = (w = 'true') => sys(`select * from private.push_outbox where ${w} order by id`);
const take = async at => (await sys(`select push_take($1::timestamptz) r`, [at]))[0].r;
const done = out => sys(`select push_done($1::bigint[])`, [out.flatMap(x => x.ids)]);
const W = (o = {}) => ({id: 7, capId: 'cap1', type: 'Wind', severity: 'Severe', certainty: 'Likely', level: 'Orange', issued: '2026-12-19T10:00:00+00:00', updated: '2026-12-19T10:00:00+00:00', onset: '2026-12-20T03:00:00+00:00', expiry: '2026-12-20T09:00:00+00:00',
  headline: 'Status Orange - Wind warning for Cork, Waterford, Wexford', description: '<p>Very strong winds &amp; gusts.</p><p>Potential impacts:</p><p>&bull; Fallen trees</p><p>&bull; Power&nbsp;cuts</p>', status: 'Warning', regions: ['EI04', 'EI27', 'EI30'], ...o});
const save = (list, at) => sys(`select private.weather_save($1::jsonb, $2::timestamptz)`, [JSON.stringify(list), at]);

// What the app gets
await save([], '2026-12-19T09:00:00Z');
let d = await doc('weather');
ok('no warnings: an empty list, with when it was read', d.data && d.data.alerts.length === 0 && d.data.at === '2026-12-19T09:00:00Z', d);
await save([W({level: 'Yellow', headline: 'Status Yellow - Wind warning for Clare, Mayo', regions: ['EI03', 'EI20'], capId: 'y1'})], '2026-12-19T09:30:00Z');
ok('yellow somewhere else isn’t ours: nothing is written', (await doc('weather')).data.at === '2026-12-19T09:00:00Z');
await save([W({level: 'Yellow', headline: 'Status Yellow - Rain warning for Wexford', capId: 'y2', type: 'Rain'}), W({level: 'Orange', headline: 'Status Orange - Wind warning for Mayo', regions: ['EI20'], capId: 'o2'})], '2026-12-19T10:00:00Z');
d = (await doc('weather')).data.alerts;
ok('yellow for Wexford and orange elsewhere show in the app, ours first', d.length === 2 && d[0].id === 'y2' && d[0].home === true && d[1].id === 'o2' && d[1].home === false, d);
ok('…and neither goes to a phone', (await box()).length === 0);
await save([W()], '2026-12-19T22:40:00Z');
d = (await doc('weather')).data.alerts;
ok('Met Éireann’s words, without the HTML, one line each', d[0].what === 'Very strong winds & gusts.\nPotential impacts:\n• Fallen trees\n• Power cuts' && d[0].t === 'Status Orange - Wind warning for Cork, Waterford, Wexford', d);
ok('its times are kept', d[0].from === '2026-12-20T03:00:00Z' && d[0].until === '2026-12-20T09:00:00Z' && d[0].level === 'orange');

// Thiago's phone
let q = await box();
ok('orange for Wexford is queued for Thiago only', q.length === 1 && q[0].user_id === T && q[0].tell === 'weather' && q[0].title === 'Orange warning for Wexford' && !q[0].urgent && /Sun 20 Dec 03:00 to Sun 20 Dec 09:00\. Source: Met Éireann\.$/.test(q[0].body), q);
await save([W({capId: 'cap2', expiry: '2026-12-20T12:00:00+00:00'})], '2026-12-19T22:45:00Z');
ok('the same warning with a new time isn’t told again', (await box()).length === 1);
await sys(`update private.push_outbox set made_at = '2026-12-19T22:40:00Z'`);
let out = await take('2026-12-19T23:10:00Z');
ok('orange waits for the quiet hours to end', out.length === 0, out);
await save([W({capId: 'cap3', level: 'Red', headline: 'Status Red - Wind warning for Wexford'})], '2026-12-19T23:20:00Z');
out = await take('2026-12-19T23:21:00Z');
ok('red rings in quiet hours, and only the red one', out.length === 1 && out[0].user === T && out[0].messages.length === 1 && out[0].messages[0].title === 'Red warning for Wexford' && out[0].ids.length === 1, out);
await done(out);
await save([W({capId: 'cap4'})], '2026-12-20T02:00:00Z');
ok('back to orange: not told again', (await box()).length === 2);
out = await take('2026-12-20T08:00:00Z');
ok('at 08:00 the orange one arrives', out.length === 1 && out[0].messages[0].title === 'Orange warning for Wexford', out);
await done(out);
await save([W({capId: 'cap9', onset: '2026-12-28T03:00:00+00:00', expiry: '2026-12-28T09:00:00+00:00'})], '2026-12-27T10:00:00Z');
ok('another storm a week later is told', (await box()).length === 3);
await save([W({capId: 'cap10', type: 'Rain', headline: 'Status Orange - Rain warning for Leinster'})].map(w => ({...w, onset: '2026-12-28T03:00:00+00:00', expiry: '2026-12-28T09:00:00+00:00'})), '2026-12-27T11:00:00Z');
ok('Wexford is found by its region code when the headline doesn’t name it, and another kind of warning is told too', (await box()).length === 4);
await sys(`update private.push_outbox set sent_at = now(), status = 'sent' where sent_at is null`);
await save([W({onset: '2026-12-28T03:00:00+00:00', expiry: '2026-12-28T09:00:00+00:00'})], '2026-12-28T09:00:00Z');
ok('a warning that ended goes', (await doc('weather')).data.alerts.length === 0);
await save([], '2026-12-28T15:30:00Z');
ok('nothing new for 6 hours: the time is refreshed, so the app knows it’s alive', (await doc('weather')).data.at === '2026-12-28T15:30:00Z');

// Reading: a bad answer never wipes the warnings
await save([W({onset: '2027-12-28T03:00:00+00:00', expiry: '2099-12-29T09:00:00+00:00'})], '2026-12-28T16:00:00Z');
const keep = JSON.stringify((await doc('weather')).data);
for (const [nm, code, body] of [['an error', 503, 'down'], ['a page instead of data', 200, '<html>'], ['something else', 200, '{"error":"x"}']]){
  await sys(`select private.weather_ask()`);
  await sys(`insert into net._http_response select ask, $1, $2, null from private.weather_read`, [code, body]);
  await sys(`select private.weather_take()`);
  const s = (await sys(`select * from private.weather_read`))[0];
  ok(`Met Éireann answers with ${nm}: the last good warnings stay, and it’s noted`, JSON.stringify((await doc('weather')).data) === keep && !!s.error, s);
}
await sys(`select private.weather_ask()`); await sys(`select private.weather_take()`);
ok('no answer yet: noted too', (await sys(`select error from private.weather_read`))[0].error === 'no answer');
await sys(`insert into net._http_response select ask, 200, '[]', null from private.weather_read`); await sys(`select private.weather_take()`);
ok('a good answer clears it', (await sys(`select error from private.weather_read`))[0].error === null && (await doc('weather')).data.alerts.length === 0);
ok('it only ever asks Met Éireann', (await sys(`select distinct url from net.asked`)).map(x => x.url).join() === 'https://www.met.ie/Open_Data/json/warning_IRELAND.json');

// The morning check (Monday 21 Dec 2026, 08:10)
const put = (id, data) => sys(`insert into docs (coll, id, data) values ('config', $1, $2::jsonb) on conflict (coll, id) do update set data = excluded.data`, [id, JSON.stringify(data)]);
const items = async at => (await sys(`select * from private.watch_items($1::timestamptz)`, [at]));
const fresh = at => sys(`update private.weather_read set read_at = $1::timestamptz`, [at]);
await sys(`delete from private.push_outbox`);
await put('advice', {at: '2026-12-20T22:05:00Z'}); await put('facts', {checkedAt: '2026-12-20T22:10:00Z'}); await put('prep', {checkedAt: '2026-12-20T22:15:00.000Z'});
await fresh('2026-12-21T07:39:00Z');
q = await items('2026-12-21T08:10:00Z');
ok('all saved on Sunday: nothing to say', q.length === 0, q);
await put('facts', {checkedAt: '2026-12-13T22:10:00Z'}); await put('prep', {checkedAt: 'soon'});
q = await items('2026-12-21T08:10:00Z');
ok('a part the review didn’t save is named (an unreadable date counts as not saved)', q.length === 1 && q[0].t === 'Claude’s Sunday review didn’t save the rules and rates, the preparedness news. Ask Claude in the project chat to run it.', q);
q = await items('2026-12-20T23:00:00Z');
ok('on Sunday night it doesn’t complain about this Sunday yet', !q.some(x => /money review/.test(x.t)), q);
for (const [at, n] of [['2026-07-05T21:30:00Z', 0], ['2026-07-05T19:30:00Z', 1]]){
  await put('advice', {at}); await put('facts', {checkedAt: at}); await put('prep', {checkedAt: at});
  ok(`summer time (Monday 6 July 2026): a review of ${at.slice(11, 16)} UTC ${n ? 'was before Sunday evening' : 'counts'}`, (await items('2026-07-06T08:10:00Z')).filter(x => x.id === 'sunday').length === n);
}
await put('advice', {at: '2026-12-20T22:05:00Z'}); await put('facts', {checkedAt: '2026-12-13T22:10:00Z'}); await put('prep', {checkedAt: 'soon'});
await fresh('2026-12-21T02:00:00Z');
ok('warnings not read for over 3 hours are flagged', (await items('2026-12-21T08:10:00Z')).some(x => x.id === 'weather' && /Mon 21 Dec 02:00/.test(x.t)));
await sys(`select private.watch_run('2026-12-21T08:10:00Z')`);
d = await doc('watch'); q = await box();
ok('it writes what’s wrong for the app, and tells Thiago once', d.data.items.length === 2 && d.data.at === '2026-12-21T08:10:00Z' && q.length === 1 && q[0].user_id === T && q[0].tell === 'system' && q[0].body.split('\n').length === 2, q);
await sys(`select private.watch_run('2026-12-22T08:10:00Z')`);
ok('the next day the same problems don’t ring again', (await box()).length === 1 && (await doc('watch')).data.items.length === 2);
await sys(`select private.watch_run('2026-12-28T08:10:00Z')`);
ok('still wrong a week later: told again', (await box()).length === 2);
await fresh('2026-12-29T07:39:00Z'); await put('facts', {checkedAt: '2026-12-27T22:10:00Z'}); await put('prep', {checkedAt: '2026-12-27T22:10:00Z'}); await put('advice', {at: '2026-12-27T22:10:00Z'});
await sys(`select private.watch_run('2026-12-29T08:10:00Z')`);
ok('fixed: the list is empty and nothing is sent', (await doc('watch')).data.items.length === 0 && (await box()).length === 2);
await fresh('2026-12-29T22:00:00Z');
await sys(`select private.watch_run('2026-12-30T08:10:00Z')`);
ok('broken again after being fixed: told again', (await box()).length === 3);
await sys(`update private.push_outbox set sent_at = '2026-12-30T09:00:00Z', status = 'failed' where id = (select max(id) from private.push_outbox)`);
await sys(`insert into private.push_outbox (user_id, tell, title, body, sent_at, status) values ('${R}', 'buys', 'x', 'y', '2026-12-30T10:00:00Z', 'nodevice')`);
q = await items('2026-12-30T12:00:00Z');
ok('a notification that couldn’t be sent, and a phone that lost its notifications, are both flagged', q.some(x => x.t === '1 notification couldn’t be sent in the last day.') && q.some(x => /^Rory’s phone isn’t getting notifications/.test(x.t)), q);
await sys(`insert into cron.job_run_details values ('2026-12-01T00:00:00Z'), ('2026-12-30T00:00:00Z')`); await sys(`select private.watch_run('2026-12-31T08:10:00Z')`);
ok('the scheduler’s log keeps a week', (await sys(`select * from cron.job_run_details`)).length === 1);

// Choices and the evening summary
await sys(`delete from private.push_outbox`);
await sys(`insert into push_prefs (user_id, data) values ('${T}', '{"weather":"off","system":"evening"}')`);
await sys(`insert into push_prefs (user_id, data) values ('${R}', '{"moves":"evening"}')`);
await sys(`select private.push_thiago('weather', 'Red warning for Wexford', 'x', 'weather', true)`);
await sys(`select private.push_thiago('system', 'Week by Week needs a look', 'The review didn’t save.', 'watch')`);
await sys(`insert into private.push_outbox (user_id, tell, title, body, cats) values ('${R}', 'shop', 'The shop', 'Aldi', '{"Groceries": 10}'), ('${R}', 'moves', 'Money moved', 'Joint → Vault €46', null)`);
await sys(`update private.push_outbox set made_at = '2027-01-05T12:00:00Z'`);
out = await take('2027-01-05T13:00:00Z');
ok('a kind that’s off stays off, even a red warning; the rest waits for the evening', out.length === 0 && (await box(`tell = 'weather'`))[0].status === 'off', out);
out = await take('2027-01-05T21:01:00Z');
const me = out.find(x => x.user === T), ro = out.find(x => x.user === R);
ok('the evening summary says what it is when it isn’t the shop', me && me.messages[0].title === 'This evening’s summary' && me.messages[0].body === '• The review didn’t save.', out);
ok('…and the shop’s totals no longer hide the other kinds', ro && ro.messages[0].title === 'This evening’s summary' && ro.messages[0].body === 'Groceries €10.00\n1 purchase logged\n• Joint → Vault €46', out);

// The locks
const as = async (role, uid, q) => { await db.exec(`select set_config('request.jwt.claim.sub', '${uid || ''}', false); set role ${role};`); try { await db.query(q); return 'ok'; } catch (e) { return e.code; } finally { await db.exec('reset role'); } };
for (const f of [`private.weather_save('[]', now())`, `private.weather_take()`, `private.watch_run(now())`, `private.push_thiago('system', 'a', 'b', 'c')`, `private.doc_keep('settings', '{}')`])
  ok(`the app can’t call ${f.split('(')[0]}`, await as('authenticated', T, `select ${f}`) === '42501');
ok('three jobs on the scheduler', (await sys(`select * from cron.job`)).length === 3);
ok('a backup import takes the two documents away and the next reading brings them back', await (async () => { await sys(`delete from docs where id = 'weather'`); await save([], '2027-01-06T10:00:00Z'); return !!(await doc('weather')).data; })());

console.log(`${pass} of ${pass + fail} passed`);
process.exit(fail ? 1 : 0);
