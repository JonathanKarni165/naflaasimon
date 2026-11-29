-- Required tutor fields are checked on the server too, not only in the form (2026-11-29). Safe to run again.
-- Admins (example profiles) and app.bypass are exempt, like the other tutor triggers.
-- The text after "required:" is shown to the person as is (src/api/supabase.js), so it is in Hebrew.

-- Private details: phone (real characters, not just "-"), address, birth date, age 16+.
create or replace function public.require_tutor_contact()
 returns trigger language plpgsql security definer set search_path to 'public' as $function$
begin
  if public.is_admin() or current_setting('app.bypass', true) = 'on' then return new; end if;
  if coalesce(btrim(new.phone), '') = '' then raise exception 'tutor details required: טלפון'; end if;
  if new.phone !~ '^\+?[0-9 ()-]{7,20}$' or length(regexp_replace(new.phone, '\D', '', 'g')) < 7 then
    raise exception 'tutor details required: מספר טלפון תקין';
  end if;
  if coalesce(btrim(new.address), '') = '' then raise exception 'tutor details required: כתובת מגורים'; end if;
  if new.birth_date is null then raise exception 'tutor details required: תאריך לידה'; end if;
  if new.birth_date > (current_date - interval '16 years') then raise exception 'tutor details required: גיל 16 ומעלה'; end if;
  return new;
end $function$;

-- Public profile: full name, photo, at least one subject, how they teach, and for each way a city / place / price in range.
create or replace function public.require_tutor_fields()
 returns trigger language plpgsql security definer set search_path to 'public' as $function$
begin
  if public.is_admin() or current_setting('app.bypass', true) = 'on' then return new; end if;
  if array_length(regexp_split_to_array(btrim(coalesce(new.name, '')), '\s+'), 1) < 2 then raise exception 'tutor details required: שם מלא (שם ושם משפחה)'; end if;
  if coalesce(btrim(new.photo), '') = '' then raise exception 'tutor details required: תמונה'; end if;
  if coalesce(cardinality(new.subjects), 0) = 0 then raise exception 'tutor details required: לפחות מקצוע אחד'; end if;
  if not (new.teaches_frontal or new.teaches_online) then raise exception 'tutor details required: פרונטלי, אונליין או שניהם'; end if;
  if new.teaches_frontal then
    if coalesce(btrim(new.city), '') = '' then raise exception 'tutor details required: עיר לשיעורים פרונטליים'; end if;
    if new.lesson_place is null then raise exception 'tutor details required: איפה מתקיים השיעור'; end if;
    if new.price_frontal is null or new.price_frontal not between 40 and 500 then raise exception 'tutor details required: מחיר פרונטלי בין 40 ל־500 ₪'; end if;
  end if;
  if new.teaches_online and (new.price_online is null or new.price_online not between 40 and 500) then
    raise exception 'tutor details required: מחיר אונליין בין 40 ל־500 ₪';
  end if;
  return new;
end $function$;

drop trigger if exists tutors_required on public.tutors;
create trigger tutors_required before insert or update on public.tutors
  for each row execute function public.require_tutor_fields();
