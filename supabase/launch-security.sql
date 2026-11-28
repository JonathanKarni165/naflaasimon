-- נפל האסימון: pre-launch security fixes (2026-11-28). Safe to run more than once.

-- 1. A review can't be moved to another tutor: the update policy only checked the author, so editing your review
--    could re-point it at any tutor and skip the "only real students review" rule (can_review).
create or replace function public.review_fill() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.user_name := coalesce(public.reviewer_name(new.user_id), 'תלמיד/ה');
  if tg_op = 'UPDATE' then
    new.tutor_id := old.tutor_id; new.user_id := old.user_id;
    new.created_at := old.created_at; new.updated_at := now();
  else new.created_at := now(); end if;
  return new;
end $$;

-- 2. The name shown on a group chat message comes from the sender's profile, not from the browser
--    (before, anyone could post as "נפל האסימון" or as the tutor).
create or replace function public.group_message_fill() returns trigger
language plpgsql security definer set search_path = public as $$
declare tname text;
begin
  if tg_op = 'UPDATE' then new.user_id := old.user_id; new.is_tutor := old.is_tutor; new.group_id := old.group_id; new.created_at := old.created_at; end if;
  if new.is_tutor then
    select t.name into tname from public.groups g join public.tutors t on t.id = g.tutor_id where g.id = new.group_id;
    new.user_name := coalesce(tname, 'המורה');
  else
    new.user_name := coalesce(public.reviewer_name(new.user_id), 'תלמיד/ה');
  end if;
  return new;
end $$;
revoke execute on function public.group_message_fill() from anon, authenticated, public;
drop trigger if exists group_message_fill on public.group_messages;
create trigger group_message_fill before insert or update on public.group_messages
  for each row execute function public.group_message_fill();

-- 3. Sample tutors (is_example) can't receive inquiries or group sign-ups: nobody would ever answer.
create or replace function public.block_example_contact() returns trigger
language plpgsql security definer set search_path = public as $$
declare tid uuid;
begin
  if tg_table_name = 'group_seats' then select g.tutor_id into tid from public.groups g where g.id = new.group_id;
  else tid := new.tutor_id; end if;
  if exists (select 1 from public.tutors where id = tid and is_example) and current_setting('app.bypass', true) is distinct from 'on' then
    raise exception 'example tutor';
  end if;
  return new;
end $$;
revoke execute on function public.block_example_contact() from anon, authenticated, public;
drop trigger if exists block_example on public.inquiries;
create trigger block_example before insert on public.inquiries for each row execute function public.block_example_contact();
drop trigger if exists block_example on public.group_seats;
create trigger block_example before insert on public.group_seats for each row execute function public.block_example_contact();
drop trigger if exists block_example on public.guest_requests;
create trigger block_example before insert on public.guest_requests for each row execute function public.block_example_contact();

-- 4. Advisor warnings: fixed search_path.
alter function public.guest_protect() set search_path = public;
alter function public.reset_decline_seen() set search_path = public;
