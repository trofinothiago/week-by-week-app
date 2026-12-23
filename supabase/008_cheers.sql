-- Week by Week, milestones and cheers (23 Dec 2026, asked by Thiago, like Puff by Puff and Bite by Bite).
-- 1. Rory cheers a milestone from his own account, with one tap: an answer of kind 'cheer' (ref = the milestone's id, asked = the day it was
--    reached, what = what it was). Nothing has to be open: the app works the milestones out from the data. One cheer each, never changed.
--    The database writes its History line and tells Thiago, like his other answers.
-- 2. A new kind for Rory's phone, 'wins': a new milestone or a surprise unlocked (the app's History line says it), with its own choice.

alter table public.answers drop constraint answers_data_check;
alter table public.answers add constraint answers_data_check check (
  jsonb_typeof(data) = 'object'
  and data->>'kind' in ('compare', 'wish', 'plan', 'cheer')
  and data->>'answer' in ('yes', 'no')
  and length(coalesce(data->>'ref', '')) between 1 and 120
  and length(coalesce(data->>'asked', '')) between 10 and 40
  and length(btrim(coalesce(data->>'said', ''))) between 2 and 500
  and (data->>'kind' <> 'cheer' or length(btrim(coalesce(data->>'what', ''))) between 2 and 200));

create or replace function private.answer_in() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  q jsonb; title text; short text; ts timestamptz := now(); day date;
  ans text := new.data->>'answer'; said text := btrim(new.data->>'said');
begin
  if (select private.my_role()) = 'editor' then   -- only a backup import (doc_import) gets here as the editor: old answers come back as they were
    return new;
  end if;
  new.at := ts;
  new.answered_by := auth.uid();
  new.data := new.data || jsonb_build_object('at', to_char(ts at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'), 'said', said);
  if new.data->>'kind' = 'cheer' then   -- a cheer for a milestone the app worked out from the data: nothing to be open, one cheer each
    begin day := (new.data->>'asked')::date; exception when others then day := null; end;
    if coalesce(new.data->>'ref', '') !~ '^[a-z]{2,6}\.[A-Za-z0-9._-]{1,60}$' or day is null
       or day < (ts at time zone 'Europe/Dublin')::date - 60 or day > (ts at time zone 'Europe/Dublin')::date + 1 then
      raise exception 'That isn''t a milestone' using errcode = '22023';
    end if;
    if exists (select 1 from public.answers a where a.data->>'kind' = 'cheer' and a.data->>'ref' = new.data->>'ref') then
      raise exception 'Already cheered' using errcode = '23505';
    end if;
    new.data := new.data || jsonb_build_object('what', btrim(new.data->>'what'));
    insert into public.docs (coll, id, data) values ('changelog', 'ans' || new.id, jsonb_build_object(
      'at', new.data->>'at', 'date', to_char(ts at time zone 'Europe/Dublin', 'YYYY-MM-DD'), 'kind', 'plan',
      'text', 'Rory cheered, from his own account: ' || (new.data->>'what') || ' (“' || said || '”).',
      'short', 'Rory cheered: ' || (new.data->>'what') || ' · “' || said || '”', 'step', 'cheer', 'rory', 'cheer', 'tell', 'answers'));
    return new;
  end if;
  if new.data->>'kind' = 'compare' then
    select d.data into q from public.docs d where d.coll = 'compare' and d.id = new.data->>'ref';
    if q is null or q->'rory' is null or q->>'status' = 'applied'
       or q->'rory'->>'asked' is distinct from new.data->>'asked' or q->'rory'->>'plan' is distinct from new.data->>'plan' then
      raise exception 'That question isn''t open' using errcode = '22023';
    end if;
    title := 'Compare, ' || coalesce(q->>'name', '') || ' · ' || coalesce(q->'rory'->>'planName', '');
    short := 'Rory said ' || ans || ' to ' || coalesce(q->>'name', '') || ' · ' || coalesce(q->'rory'->>'planName', '') || ': “' || said || '”';
  elsif new.data->>'kind' = 'plan' then
    select d.data into q from public.docs d where d.coll = 'config' and d.id = 'plan';
    if q is null or q->'wayAsk' is null or q->'wayAsk'->>'ref' is distinct from new.data->>'ref'
       or q->'wayAsk'->>'asked' is distinct from new.data->>'asked' or q->'wayOut'->>'ref' is not distinct from new.data->>'ref' then
      raise exception 'That question isn''t open' using errcode = '22023';
    end if;
    title := 'the way out, ' || coalesce(q->'wayAsk'->>'title', '');
    short := 'Rory said ' || ans || ' to the way out: “' || said || '”';
  else
    select d.data into q from public.docs d where d.coll = 'wishlist' and d.id = new.data->>'ref';
    if q is null or coalesce(q->>'status', 'waiting') in ('bought', 'dropped')
       or coalesce(q->>'asked', q->>'addedAt') is distinct from new.data->>'asked' then
      raise exception 'That question isn''t open' using errcode = '22023';
    end if;
    title := 'wishlist, ' || coalesce(q->>'what', '') || ' €' || to_char(coalesce((q->>'price')::numeric, 0), 'FM999,990.00');
    short := 'Rory said ' || ans || ' to ' || coalesce(q->>'what', '') || ': “' || said || '”';
  end if;
  if exists (select 1 from public.answers a where a.data->>'kind' = new.data->>'kind' and a.data->>'ref' = new.data->>'ref' and a.data->>'asked' = new.data->>'asked') then
    raise exception 'Already answered' using errcode = '23505';
  end if;
  insert into public.docs (coll, id, data) values ('changelog', 'ans' || new.id, jsonb_build_object(
    'at', new.data->>'at', 'date', to_char(ts at time zone 'Europe/Dublin', 'YYYY-MM-DD'), 'kind', 'decision',
    'text', 'Rory’s answer, from his own account (' || title || '): ' || ans || ', “' || said || '”.',
    case new.data->>'kind' when 'compare' then 'cmp' when 'plan' then 'wo' else 'wish' end, new.data->>'ref',
    'step', 'answer', 'rory', ans, 'short', short, 'tell', 'answers'));
  return new;
end $$;
revoke all on function private.answer_in() from public;

create or replace function private.push_prefs_ok(p jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select jsonb_typeof(p) = 'object' and length(p::text) <= 2000
    and not exists (select 1 from jsonb_each(p) e where e.key in ('buys', 'shop', 'moves', 'pots', 'asks', 'decided', 'edits', 'report', 'answers', 'weather', 'system', 'wins')
                    and e.value #>> '{}' not in ('now', 'evening', 'off'))
    and coalesce(p->>'digestAt', '21:00') ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
    and (p->'quiet' is null or jsonb_typeof(p->'quiet') = 'null' or (
         coalesce(p->'quiet'->>'from', '') ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' and coalesce(p->'quiet'->>'to', '') ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'))
$$;

create or replace function private.push_prefs_of(p_user uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select '{"buys":"now","shop":"evening","moves":"now","pots":"now","asks":"now","decided":"now","edits":"now","report":"now","answers":"now","weather":"now","system":"now","wins":"now",
           "digestAt":"21:00","quiet":{"from":"23:00","to":"08:00"}}'::jsonb
         || coalesce((select p.data from public.push_prefs p where p.user_id = p_user), '{}'::jsonb)
$$;

create or replace function private.push_title(p_tell text, p_rory text) returns text
language sql immutable set search_path = '' as $$
  select case p_tell
    when 'buys' then 'Purchase' when 'shop' then 'The shop' when 'moves' then 'Money moved'
    when 'pots' then 'A pot was used' when 'asks' then 'Thiago is asking you'
    when 'decided' then case when p_rory = 'no' then 'Decided without you' else 'Decided' end
    when 'edits' then 'Changed or undone' when 'report' then 'Your weekly report'
    when 'answers' then case when p_rory = 'cheer' then 'Rory cheered you on' else 'Rory answered' end
    when 'wins' then 'Well done' else 'Week by Week' end
$$;

create or replace function private.push_watch() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  d jsonb; tell text; body text; who text; ref text;
begin
  if current_setting('wbw.importing', true) = 'on' then   -- a backup coming back in is not news
    return null;
  end if;
  if tg_op = 'INSERT' then
    d := new.data; tell := d->>'tell'; ref := new.id;
    if tell is null or tell not in ('buys', 'shop', 'moves', 'pots', 'asks', 'decided', 'edits', 'report', 'answers', 'wins') then
      return null;
    end if;
    body := coalesce(nullif(btrim(d->>'short'), ''), btrim(d->>'text'), '');
  else
    d := old.data; tell := 'edits'; ref := old.id;
    who := coalesce((select m.name from public.members m where m.user_id = (select auth.uid())), 'Someone outside the app');
    body := who || case when tg_op = 'DELETE' then ' deleted a History line: “' || coalesce(old.data->>'text', '') || '”'
                        else ' changed a History line: “' || coalesce(old.data->>'text', '') || '” is now “' || coalesce(new.data->>'text', '') || '”' end;
  end if;
  if body = '' then
    return null;
  end if;
  insert into private.push_outbox (user_id, tell, title, body, cats, ref)
    select m.user_id, tell, private.push_title(tell, d->>'rory'), left(body, 500),
           case when jsonb_typeof(d->'cats') = 'object' then d->'cats' end, ref
    from public.members m where m.role = case when tell = 'answers' then 'editor' else 'viewer' end;
  return null;
end $$;
