-- Week by Week, the total update, step 3 (18 Dec 2026): the database looks after itself, without Claude.
-- 1. Met Éireann's weather warnings (its open data) are read every 30 minutes into config/weather, in its own words.
--    Orange and red for Wexford go to Thiago's phone; red rings in quiet hours too.
-- 2. Every morning it checks that the Sunday review was saved, that the warnings are being read and that the
--    notifications are going out: what's wrong goes into config/watch (the app shows it) and to Thiago's phone.
-- Two new kinds for Thiago, 'weather' and 'system', each with its own choice like the others.
-- Met Éireann's licence (CC BY 4.0, its own version): name it as the source, never change a warning's words, keep it up to date.

/* ---------- the queue: two kinds for Thiago that don't come from a History line ---------- */
alter table private.push_outbox add column urgent boolean not null default false;   -- rings in quiet hours too (a red warning); still off when that kind is off

create or replace function private.push_prefs_ok(p jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select jsonb_typeof(p) = 'object' and length(p::text) <= 2000
    and not exists (select 1 from jsonb_each(p) e where e.key in ('buys', 'shop', 'moves', 'pots', 'asks', 'decided', 'edits', 'report', 'answers', 'weather', 'system')
                    and e.value #>> '{}' not in ('now', 'evening', 'off'))
    and coalesce(p->>'digestAt', '21:00') ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
    and (p->'quiet' is null or jsonb_typeof(p->'quiet') = 'null' or (
         coalesce(p->'quiet'->>'from', '') ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' and coalesce(p->'quiet'->>'to', '') ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'))
$$;

create or replace function private.push_prefs_of(p_user uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select '{"buys":"now","shop":"evening","moves":"now","pots":"now","asks":"now","decided":"now","edits":"now","report":"now","answers":"now","weather":"now","system":"now",
           "digestAt":"21:00","quiet":{"from":"23:00","to":"08:00"}}'::jsonb
         || coalesce((select p.data from public.push_prefs p where p.user_id = p_user), '{}'::jsonb)
$$;

create or replace function private.push_due(p_now timestamptz) returns table (id bigint, user_id uuid, part text)
language sql stable security definer set search_path = '' as $$
  select o.id, o.user_id, case when o.tell = 'test' or o.urgent or coalesce(s.p->>o.tell, 'now') = 'now' then 'now' else 'evening' end
  from private.push_outbox o
  cross join lateral (select private.push_prefs_of(o.user_id) as p) s
  where o.sent_at is null and (o.taken_at is null or o.taken_at < p_now - interval '5 minutes')
    and (o.tell = 'test' or o.urgent or (not private.push_quiet(s.p, p_now) and (
         coalesce(s.p->>o.tell, 'now') = 'now'
         or (s.p->>o.tell = 'evening' and o.made_at < private.push_last_digest(s.p, p_now)))))
$$;

create function private.push_thiago(p_tell text, p_title text, p_body text, p_ref text, p_urgent boolean default false) returns void
language sql security definer set search_path = '' as $$
  insert into private.push_outbox (user_id, tell, title, body, ref, urgent)
    select m.user_id, p_tell, p_title, left(p_body, 500), p_ref, p_urgent from public.members m where m.role = 'editor'
$$;
revoke all on function private.push_thiago(text, text, text, text, boolean) from public;

/* ---------- small helpers ---------- */
create function private.utc(t timestamptz) returns text
language sql immutable set search_path = '' as $$ select to_char(t at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') $$;
create function private.ts(t text) returns timestamptz   -- a date written by someone else: nothing when it can't be read
language plpgsql stable set search_path = '' as $$ begin return t::timestamptz; exception when others then return null; end $$;
create function private.plain(h text) returns text       -- Met Éireann's words without their HTML: one line per paragraph
language sql immutable set search_path = '' as $$
  select btrim(regexp_replace(regexp_replace(replace(replace(replace(replace(replace(replace(replace(
    regexp_replace(regexp_replace(coalesce(h, ''), '<\s*(/p|/li|br\s*/?)\s*>', E'\n', 'gi'), '<[^>]*>', '', 'g'),
    '&nbsp;', ' '), '&bull;', '•'), '&lt;', '<'), '&gt;', '>'), '&quot;', '"'), '&#39;', ''''), '&amp;', '&'),
    '[ \t]*\n\s*', E'\n', 'g'), '[ \t]{2,}', ' ', 'g'), E' \n\t')
$$;
-- A document the database keeps for the app.
create function private.doc_keep(p_id text, p_data jsonb) returns void
language sql security definer set search_path = '' as $$
  insert into public.docs (coll, id, data) values ('config', p_id, p_data) on conflict (coll, id) do update set data = excluded.data
$$;
revoke all on function private.utc(timestamptz), private.ts(text), private.plain(text), private.doc_keep(text, jsonb) from public;

/* ---------- Met Éireann's warnings ---------- */
create table private.weather_read (one boolean primary key default true check (one), ask bigint, read_at timestamptz, error text);
insert into private.weather_read default values;
create table private.weather_told (id bigint generated always as identity primary key, type text not null, rank integer not null, until timestamptz not null, at timestamptz not null default now());

-- Saves what Met Éireann says now: every warning for Wexford, and orange or red ones anywhere in Ireland.
-- The document is written only when something changed, or every 6 hours (so the app can see the reading is alive).
create function private.weather_save(p jsonb, p_now timestamptz) returns void
language plpgsql security definer set search_path = '' as $$
declare
  list jsonb; was jsonb; w record; r integer; seen bigint;
begin
  if jsonb_typeof(p) is distinct from 'array' or exists (select 1 from jsonb_array_elements(p) e where jsonb_typeof(e) <> 'object') then
    raise exception 'not a list of warnings' using errcode = '22023';
  end if;
  select coalesce(jsonb_agg(x.a order by x.home desc, x.rank desc, x.f), '[]'::jsonb) into list from (
    select h.home, array_position(array['yellow', 'orange', 'red'], lower(e->>'level')) as rank, private.ts(e->>'onset') as f,
      jsonb_build_object('id', coalesce(e->>'capId', e->>'id'), 'level', lower(e->>'level'), 'type', left(coalesce(e->>'type', 'Weather'), 60),
        't', left(private.plain(e->>'headline'), 300), 'what', left(private.plain(e->>'description'), 1500),
        'from', private.utc(private.ts(e->>'onset')), 'until', private.utc(private.ts(e->>'expiry')), 'issued', private.utc(private.ts(coalesce(e->>'updated', e->>'issued'))), 'home', h.home) as a
    from jsonb_array_elements(p) e
    cross join lateral (select coalesce(e->'regions' ? 'EI30', false) or coalesce(e->>'headline', '') ~* '\mWexford\M' as home) h   -- EI30: County Wexford
    where lower(e->>'level') in ('yellow', 'orange', 'red') and (h.home or lower(e->>'level') <> 'yellow')
      and coalesce(e->>'headline', '') <> '' and private.ts(e->>'expiry') > p_now and private.ts(e->>'onset') is not null
    limit 30) x;
  select d.data into was from public.docs d where d.coll = 'config' and d.id = 'weather';
  if was is null or was->'alerts' is distinct from list or coalesce(private.ts(was->>'at'), '-infinity') < p_now - interval '6 hours' then
    perform private.doc_keep('weather', jsonb_build_object('alerts', list, 'at', private.utc(p_now)));
  end if;
  update private.weather_read set read_at = p_now, error = null;
  -- Thiago's phone: orange or red for Wexford, once; again only when it gets worse (a new time for the same warning isn't news)
  for w in select a->>'type' as type, a->>'level' as level, a->>'t' as t, (a->>'from')::timestamptz as f, (a->>'until')::timestamptz as u
           from jsonb_array_elements(list) a where (a->>'home')::boolean and a->>'level' <> 'yellow' loop
    r := case w.level when 'red' then 2 else 1 end;
    select x.id into seen from private.weather_told x where x.type = w.type and x.rank >= r and x.until >= w.f order by x.rank desc limit 1;
    if seen is not null then
      update private.weather_told set until = greatest(until, w.u) where id = seen;
    else
      insert into private.weather_told (type, rank, until, at) values (w.type, r, w.u, p_now);
      perform private.push_thiago('weather', case w.level when 'red' then 'Red' else 'Orange' end || ' warning for Wexford',
        w.t || E'\n' || to_char(w.f at time zone 'Europe/Dublin', 'Dy FMDD Mon HH24:MI') || ' to ' || to_char(w.u at time zone 'Europe/Dublin', 'Dy FMDD Mon HH24:MI') || '. Source: Met Éireann.',
        'weather', w.level = 'red');
    end if;
  end loop;
  delete from private.weather_told where until < p_now - interval '30 days';
end $$;
revoke all on function private.weather_save(jsonb, timestamptz) from public;

create function private.weather_ask() returns void
language sql security definer set search_path = '' as $$
  update private.weather_read set ask = net.http_get('https://www.met.ie/Open_Data/json/warning_IRELAND.json', timeout_milliseconds := 20000)
$$;
-- A minute later: reads the answer. A bad one changes nothing: the last good warnings stay, and the morning check says so.
create function private.weather_take() returns void
language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  select h.status_code, h.content, h.error_msg into r from net._http_response h where h.id = (select ask from private.weather_read);
  if not found then
    update private.weather_read set error = 'no answer';
  elsif r.status_code is distinct from 200 then
    update private.weather_read set error = left(coalesce(r.error_msg, 'status ' || r.status_code), 200);
  else
    perform private.weather_save(r.content::jsonb, now());
  end if;
exception when others then
  update private.weather_read set error = left(sqlerrm, 200);
end $$;
revoke all on function private.weather_ask(), private.weather_take() from public;

/* ---------- the morning check ---------- */
create table private.watch_told (id text primary key, at timestamptz not null);

create function private.watch_items(p_now timestamptz) returns table (id text, t text)
language plpgsql stable security definer set search_path = '' as $$
declare
  local timestamp := p_now at time zone 'Europe/Dublin'; sunday timestamptz; late text; n integer; w record;
begin
  -- the Sunday review (21:57): by the next morning all three of its parts carry a newer time
  sunday := (date_trunc('week', local) - interval '1 day' + interval '21 hours') at time zone 'Europe/Dublin';
  if p_now > sunday + interval '6 hours' then
    select string_agg(x.n, ', ' order by x.o) into late from (values (1, 'the money review', 'advice', 'at'), (2, 'the rules and rates', 'facts', 'checkedAt'), (3, 'the preparedness news', 'prep', 'checkedAt')) x(o, n, doc, k)
      where coalesce(private.ts((select d.data->>x.k from public.docs d where d.coll = 'config' and d.id = x.doc)), '-infinity') < sunday;
    if late is not null then
      id := 'sunday'; t := 'Claude’s Sunday review didn’t save ' || late || '. Ask Claude in the project chat to run it.'; return next;
    end if;
  end if;
  select * into w from private.weather_read;
  if coalesce(w.read_at, '-infinity') < p_now - interval '3 hours' then
    id := 'weather'; t := 'Met Éireann’s warnings haven’t been read since ' || coalesce(to_char(w.read_at at time zone 'Europe/Dublin', 'Dy FMDD Mon HH24:MI'), 'the start') || '. Until that’s fixed, look at met.ie.'; return next;
  end if;
  select count(*) into n from private.push_outbox o where (o.status = 'failed' and o.sent_at > p_now - interval '1 day')
    or (o.sent_at is null and o.tries > 0 and o.taken_at < p_now - interval '1 hour');
  if n > 0 then
    id := 'push'; t := n || case when n = 1 then ' notification' else ' notifications' end || ' couldn’t be sent in the last day.'; return next;
  end if;
  for w in select distinct m.name from private.push_outbox o join public.members m on m.user_id = o.user_id where o.status = 'nodevice' and o.sent_at > p_now - interval '1 day' order by 1 loop
    id := 'phone-' || lower(w.name); t := w.name || '’s phone isn’t getting notifications: turn them on again in the app, on that phone.'; return next;
  end loop;
end $$;
revoke all on function private.watch_items(timestamptz) from public;

create function private.watch_run(p_now timestamptz) returns void
language plpgsql security definer set search_path = '' as $$
declare items jsonb; fresh text;
begin
  select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 't', i.t)), '[]'::jsonb) into items from private.watch_items(p_now) i;
  perform private.doc_keep('watch', jsonb_build_object('at', private.utc(p_now), 'items', items));
  -- the phone: something new, or still wrong a week later
  delete from private.watch_told w where not exists (select 1 from jsonb_array_elements(items) i where i->>'id' = w.id);
  select string_agg(i->>'t', E'\n') into fresh from jsonb_array_elements(items) i
    where not exists (select 1 from private.watch_told w where w.id = i->>'id' and w.at > p_now - interval '6 days 12 hours');
  if fresh is not null then
    perform private.push_thiago('system', 'Week by Week needs a look', fresh, 'watch');
    insert into private.watch_told (id, at) select i->>'id', p_now from jsonb_array_elements(items) i
      where not exists (select 1 from private.watch_told w where w.id = i->>'id' and w.at > p_now - interval '6 days 12 hours')
      on conflict (id) do update set at = excluded.at;
  end if;
  -- the scheduler's own log only grows (a line every 20 seconds): a week of it is enough
  delete from cron.job_run_details where end_time < p_now - interval '7 days';
end $$;
revoke all on function private.watch_run(timestamptz) from public;

/* ---------- the evening summary says what it holds: the shop's totals, then any other kind chosen for the evening ---------- */
create or replace function public.push_take(p_now timestamptz default now()) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  u record; p jsonb; out jsonb := '[]'::jsonb; msgs jsonb; devs jsonb;
  ids_now bigint[]; ids_eve bigint[]; dg timestamptz; t text; b text; cs text; n integer;
begin
  delete from private.push_outbox where sent_at < p_now - interval '30 days';
  update private.push_outbox set sent_at = p_now, status = 'failed'
    where sent_at is null and tries >= 3 and taken_at < p_now - interval '5 minutes';
  for u in select distinct o.user_id from private.push_outbox o where o.sent_at is null loop
    p := private.push_prefs_of(u.user_id); dg := private.push_last_digest(p, p_now);
    -- what this person turned off is dropped
    update private.push_outbox o set sent_at = p_now, status = 'off'
      where o.user_id = u.user_id and o.sent_at is null and o.tell <> 'test' and coalesce(p->>o.tell, 'now') = 'off';
    -- nothing to send to: no device turned on
    select coalesce(jsonb_agg(jsonb_build_object('endpoint', d.endpoint, 'p256dh', d.p256dh, 'auth', d.auth)), '[]'::jsonb) into devs
      from public.push_devices d where d.user_id = u.user_id;
    if jsonb_array_length(devs) = 0 then
      update private.push_outbox o set sent_at = p_now, status = 'nodevice' where o.user_id = u.user_id and o.sent_at is null;
      continue;
    end if;
    msgs := '[]'::jsonb;
    -- right away, all due together in one message
    select array_agg(o.id order by o.made_at),
           case when count(*) = 1 then max(o.title)
                when count(distinct o.tell) = 1 and count(distinct o.title) = 1 then max(o.title) || ' · ' || count(*)
                else count(*) || ' updates' end,
           left(case when count(*) = 1 then max(o.body) else string_agg('• ' || o.body, E'\n' order by o.urgent desc, o.made_at) end, 1500)
      into ids_now, t, b
      from private.push_outbox o join private.push_due(p_now) d on d.id = o.id
      where d.user_id = u.user_id and d.part = 'now';
    if ids_now is not null then
      msgs := msgs || jsonb_build_array(jsonb_build_object('title', t, 'body', b, 'tag', 'now-' || ids_now[1], 'url', './'));
    end if;
    -- the evening summary: the shop with its totals by category, then the other kinds in their own words
    select array_agg(o.id order by o.made_at), count(*) filter (where o.tell = 'shop'), string_agg('• ' || o.body, E'\n' order by o.made_at) filter (where o.tell <> 'shop')
      into ids_eve, n, b
      from private.push_outbox o join private.push_due(p_now) d on d.id = o.id
      where d.user_id = u.user_id and d.part = 'evening';
    if ids_eve is not null then
      select string_agg(k || ' ' || private.money(s), ' · ' order by s desc) into cs
        from (select c.key k, sum((c.value #>> '{}')::numeric) s from private.push_outbox o, jsonb_each(coalesce(o.cats, '{}'::jsonb)) c
              where o.id = any(ids_eve) and o.tell = 'shop' and jsonb_typeof(c.value) = 'number' group by c.key) tot;
      if n > 0 and cs is null then
        select string_agg('• ' || o.body, E'\n' order by o.made_at) into cs from private.push_outbox o where o.id = any(ids_eve) and o.tell = 'shop';
      elsif n > 0 then
        cs := cs || E'\n' || n || case when n = 1 then ' purchase' else ' purchases' end || ' logged';
      end if;
      msgs := msgs || jsonb_build_array(jsonb_build_object(
        'title', case when b is null then 'The shop, cigarettes and drinks' else 'This evening’s summary' end,
        'body', left(concat_ws(E'\n', cs, b), 1500),
        'tag', 'digest-' || to_char(dg at time zone 'Europe/Dublin', 'YYYY-MM-DD'), 'url', './'));
    end if;
    if jsonb_array_length(msgs) = 0 then
      continue;
    end if;
    update private.push_outbox o set taken_at = p_now, tries = o.tries + 1 where o.id = any(coalesce(ids_now, '{}') || coalesce(ids_eve, '{}'));
    out := out || jsonb_build_array(jsonb_build_object('user', u.user_id, 'devices', devs, 'messages', msgs, 'ids', to_jsonb(coalesce(ids_now, '{}') || coalesce(ids_eve, '{}'))));
  end loop;
  return out;
end $$;

select cron.schedule('wbw-weather-ask', '7,37 * * * *', 'select private.weather_ask()');
select cron.schedule('wbw-weather-take', '9,39 * * * *', 'select private.weather_take()');
select cron.schedule('wbw-watch', '10 8 * * *', 'select private.watch_run(now())');   -- 08:10 in winter, 09:10 in summer (the scheduler runs on UTC): after the quiet hours
