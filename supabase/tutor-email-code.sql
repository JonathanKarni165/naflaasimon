-- Tutor sign-up: a tutor who signed up with email + password must confirm the address with a 6-digit code
-- (sent with signInWithOtp, checked with verifyOtp) before a new tutor profile can be created.
-- Google sign-ins are verified already. Students are not affected. Admins and the bypass flag skip it.
-- The check reads the session's sign-in methods (JWT "amr"): otp / magiclink after a code, oauth for Google.
create or replace function public.tutor_email_verified() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or public.is_admin() or current_setting('app.bypass', true) = 'on' then return new; end if;
  if exists (
    select 1 from jsonb_array_elements(coalesce(auth.jwt() -> 'amr', '[]'::jsonb)) a
    where a ->> 'method' in ('otp', 'magiclink', 'oauth')
  ) then return new; end if;
  raise exception 'email_not_verified' using errcode = 'P0001';
end $$;

drop trigger if exists tutors_email_verified on public.tutors;
create trigger tutors_email_verified before insert on public.tutors
  for each row execute function public.tutor_email_verified();
