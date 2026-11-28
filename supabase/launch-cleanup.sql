-- נפל האסימון: pre-launch cleanup (2026-11-28). Run once, after the user approved the list.
-- Keeps 3 sample tutors (marked "לדוגמה" on the site) and 3 sample groups; deletes every other sample,
-- the test data between the team's own accounts, the QA accounts, and the admin statistics.
set app.bypass = 'on';
begin;

-- 1. Sample tutors: keep דנה לוי, מיכאל רוזן, נועה פרידמן. Deleting a tutor also deletes its reviews, groups, inquiries and guest requests.
delete from public.tutors where is_example and id not in (
  '33dfb143-911c-5383-a252-663394a49a8c', '3c088bce-f969-56ae-acec-5ad93fd69216', '4d93f015-a744-52d9-a7b3-de3ee4faa045');

-- 2. Sample groups: keep 3, with future dates so the home page shows them as upcoming.
delete from public.groups g using public.tutors t where t.id = g.tutor_id and t.is_example and g.id not in (
  'b5e5ba91-01ba-5394-a5d0-0b2b963ce502', 'c3d14d23-b00f-5bf5-aafa-cf72cad6a37e', '5ea402d2-70d1-5a43-a62c-f45213a26f00');
update public.groups set start_date = '2027-01-10' where id = '5ea402d2-70d1-5a43-a62c-f45213a26f00';
update public.groups set start_date = '2027-02-05' where id = 'b5e5ba91-01ba-5394-a5d0-0b2b963ce502';
update public.groups set start_date = '2026-12-20' where id = 'c3d14d23-b00f-5bf5-aafa-cf72cad6a37e';
-- Real people's test activity in the kept sample groups and to the kept sample tutors.
delete from public.group_seats s using auth.users u where u.id = s.user_id and s.group_id in (select g.id from public.groups g join public.tutors t on t.id = g.tutor_id where t.is_example) and u.email not like '%@seed.naflaasimon.invalid';
delete from public.group_messages m where m.group_id in (select g.id from public.groups g join public.tutors t on t.id = g.tutor_id where t.is_example);
delete from public.inquiries i using public.tutors t where t.id = i.tutor_id and t.is_example;
delete from public.guest_requests r using public.tutors t where t.id = r.tutor_id and t.is_example;

-- 3. Test data between the team's own accounts (Yonatan Karni, Dani Conti).
delete from public.inquiries where tutor_id in ('8df514f8-6726-4d64-b50b-224f6d8df912', '20004ee3-80ae-4dd5-a364-85296fdfb340');
delete from public.reviews where tutor_id = '20004ee3-80ae-4dd5-a364-85296fdfb340';
delete from public.groups where id = '98c413f9-3491-4fdf-a6ff-c721a80ecc51'; -- "קורס קריפטו"

-- 4. QA accounts (profile, tutor profile and their inquiries go with them).
delete from public.tutors where id = '3582b67a-871d-4eb2-9334-896105853d8e';
delete from auth.users where email in ('nafalaasimon+qa-tutor@gmail.com', 'nafalaasimon+qa-student@gmail.com');

-- 5. Placeholder accounts no longer used by any kept review or seat.
delete from auth.users u where u.email like '%@seed.naflaasimon.invalid'
  and not exists (select 1 from public.reviews r where r.user_id = u.id)
  and not exists (select 1 from public.group_seats s where s.user_id = u.id);

-- 6. Admin statistics start from zero.
delete from public.search_log;

commit;
reset app.bypass;
