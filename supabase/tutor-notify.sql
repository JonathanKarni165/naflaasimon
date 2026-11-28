-- נפל האסימון: mail when a tutor profile waits for approval (to the admin) and when it is approved or rejected (to the tutor).
-- Calls the notify-tutor Edge Function. Safe to run more than once.
create extension if not exists pg_net with schema extensions;
alter table public.tutors add column if not exists notified_status text;
-- Existing profiles: nothing to announce.
set app.bypass = 'on';
update public.tutors set notified_status = approval where notified_status is null;
reset app.bypass;

-- The function claims the state it is about to mail; a second call for the same state returns nothing.
create or replace function public.claim_tutor_notice(t uuid)
returns table (id uuid, name text, owner_id uuid, approval text, reject_reason text, headline text, subjects text[], resubmitted boolean)
language plpgsql security definer set search_path = public as $$
declare prev text; n int;
begin
  select x.notified_status into prev from public.tutors x where x.id = t;
  perform set_config('app.bypass', 'on', true);
  update public.tutors x set notified_status = x.approval where x.id = t and x.notified_status is distinct from x.approval;
  get diagnostics n = row_count;  -- (FOUND would be reset by the perform below)
  perform set_config('app.bypass', 'off', true);
  if n = 0 then return; end if;
  return query select x.id, x.name, x.owner_id, x.approval, x.reject_reason, x.headline, x.subjects, prev = 'rejected' from public.tutors x where x.id = t;
end $$;
revoke execute on function public.claim_tutor_notice(uuid) from anon, authenticated, public;
grant execute on function public.claim_tutor_notice(uuid) to service_role;

create or replace function public.notify_tutor_status() returns trigger
language plpgsql security definer set search_path = public, extensions as $$
begin
  if new.is_example then return new; end if;
  perform net.http_post(
    url := 'https://chdzyvyvdypmjgupyrvg.supabase.co/functions/v1/notify-tutor',
    body := jsonb_build_object('tutor_id', new.id),
    headers := '{"Content-Type": "application/json"}'::jsonb,
    timeout_milliseconds := 8000
  );
  return new;
exception when others then
  return new;  -- a mail problem never blocks saving the profile
end $$;
revoke execute on function public.notify_tutor_status() from anon, authenticated, public;

drop trigger if exists tutor_status_notify on public.tutors;
drop trigger if exists tutor_status_notify_new on public.tutors;
create trigger tutor_status_notify_new after insert on public.tutors
  for each row execute function public.notify_tutor_status();
-- Any change of state (the admin's decision, or a rejected profile saved again and back to "pending").
create trigger tutor_status_notify after update on public.tutors
  for each row when (old.approval is distinct from new.approval)
  execute function public.notify_tutor_status();
