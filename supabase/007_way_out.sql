-- Week by Week, the way out (20 Dec 2026, asked by Thiago): Rory says yes or no to the way out from his own account,
-- like a plan in Compare or a want on the wishlist. The question lives in config/plan.wayAsk {ref, asked, start, steps, cardTo, title};
-- it is open while it's there and config/plan.wayOut isn't that same plan already. Nothing else changes: only Rory's own account answers,
-- an answer is never changed or deleted, and the database writes its History line (tell: answers), now with "wo" for the way out.

alter table public.answers drop constraint answers_data_check;
alter table public.answers add constraint answers_data_check check (
  jsonb_typeof(data) = 'object'
  and data->>'kind' in ('compare', 'wish', 'plan')
  and data->>'answer' in ('yes', 'no')
  and length(coalesce(data->>'ref', '')) between 1 and 120
  and length(coalesce(data->>'asked', '')) between 10 and 40
  and length(btrim(coalesce(data->>'said', ''))) between 2 and 500);

create or replace function private.answer_in() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  q jsonb; title text; short text; ts timestamptz := now();
  ans text := new.data->>'answer'; said text := btrim(new.data->>'said');
begin
  if (select private.my_role()) = 'editor' then   -- only a backup import (doc_import) gets here as the editor: old answers come back as they were
    return new;
  end if;
  new.at := ts;
  new.answered_by := auth.uid();
  new.data := new.data || jsonb_build_object('at', to_char(ts at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'), 'said', said);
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
