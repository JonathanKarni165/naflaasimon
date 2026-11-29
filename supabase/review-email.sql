-- נפל האסימון: email the tutor when a student writes a new review (edge function notify-review). Safe to run again.
alter table public.reviews add column if not exists notified_at timestamptz;

create or replace function public.notify_review() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform net.http_post(
    url := 'https://chdzyvyvdypmjgupyrvg.supabase.co/functions/v1/notify-review',
    body := jsonb_build_object('id', new.id),
    headers := '{"Content-Type": "application/json"}'::jsonb,
    timeout_milliseconds := 8000
  );
  return new;
exception when others then
  return new;  -- a mail problem never blocks the review itself
end $$;

drop trigger if exists reviews_notify on public.reviews;
create trigger reviews_notify after insert on public.reviews for each row execute function public.notify_review();
