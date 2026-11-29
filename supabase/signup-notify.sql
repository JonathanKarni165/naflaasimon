-- נפל האסימון: email the site admin about every new account (edge function notify-signup). Safe to run again.
alter table public.profiles add column if not exists signup_notified_at timestamptz;
-- Accounts that exist already are not announced.
update public.profiles set signup_notified_at = coalesce(signup_notified_at, created_at);

create or replace function public.notify_signup() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform net.http_post(
    url := 'https://chdzyvyvdypmjgupyrvg.supabase.co/functions/v1/notify-signup',
    body := jsonb_build_object('id', new.id),
    headers := '{"Content-Type": "application/json"}'::jsonb,
    timeout_milliseconds := 8000
  );
  return new;
exception when others then
  return new;  -- a mail problem never blocks the sign-up itself
end $$;

drop trigger if exists profiles_notify_signup on public.profiles;
create trigger profiles_notify_signup after insert on public.profiles for each row execute function public.notify_signup();
