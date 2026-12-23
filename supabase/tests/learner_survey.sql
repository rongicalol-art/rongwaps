-- Run after 20261223120000. All synthetic fixtures roll back.
-- supabase db query --file supabase/tests/learner_survey.sql   (local or staging)
begin;

do $$
declare
  t text;
begin
  foreach t in array array['surveys', 'survey_learners', 'survey_responses'] loop
    assert not has_table_privilege('anon', 'private.' || t, 'SELECT');
    assert not has_table_privilege('authenticated', 'private.' || t, 'SELECT'), t || ' is not readable through the API';
    assert not has_table_privilege('authenticated', 'private.' || t, 'INSERT'), t || ' changes only through submit_survey';
    assert (select relrowsecurity from pg_class where oid = ('private.' || t)::regclass);
  end loop;
  assert not has_function_privilege('anon', 'public.survey_due(text)', 'EXECUTE');
  assert not has_function_privilege('anon', 'public.submit_survey(text,jsonb,jsonb,boolean)', 'EXECUTE');
  assert has_function_privilege('authenticated', 'public.survey_due(text)', 'EXECUTE');
  assert has_function_privilege('authenticated', 'public.submit_survey(text,jsonb,jsonb,boolean)', 'EXECUTE');
  assert not exists (select 1 from information_schema.columns where table_schema = 'private'
    and table_name = 'survey_responses' and (column_name ~ 'user|account|learner|at$' or data_type like 'timestamp%')),
    'the answers keep no account and no time';
end;
$$;

insert into auth.users (id, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  ('fe000000-0000-4000-8000-000000000001', 's999999999981@stu.edu.tw', now(), '{"provider":"google"}', '{}'),
  ('fe000000-0000-4000-8000-000000000002', 's999999999982@stu.edu.tw', now(), '{"provider":"google"}', '{}');
insert into auth.identities (user_id, provider_id, provider, identity_data)
select u.id, 'survey-test-' || right(u.id::text, 1), 'google',
  jsonb_build_object('sub', 'survey-test-' || right(u.id::text, 1), 'email', u.email, 'email_verified', true, 'custom_claims', jsonb_build_object('hd', 'stu.edu.tw'))
from auth.users u where u.id::text like 'fe000000-%';

-- The first learner studied on two days answer by answer and on a third whose answers were already summed up; the
-- second on two days only.
insert into public.user_review_events (user_id, event_id, card_id, reviewed_at, payload)
select u, gen_random_uuid(), 'B1L01-001', at, '{}'::jsonb
from unnest(array['fe000000-0000-4000-8000-000000000001', 'fe000000-0000-4000-8000-000000000002']::uuid[]) u,
     unnest(array[now() - interval '1 day', now() - interval '2 days', now() - interval '2 days 1 minute']) at;
insert into public.user_review_days (user_id, day, count, first_at, last_at) values
  ('fe000000-0000-4000-8000-000000000001', current_date - 200, 4, now() - interval '200 days', now() - interval '200 days');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"fe000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
do $$ begin
  assert not public.survey_due('book-2026'), 'two study days are too few';
end; $$;

select set_config('request.jwt.claims', '{"sub":"fe000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
do $$
declare
  bad jsonb;
begin
  assert public.survey_due('book-2026'), 'three study days';
  assert not public.survey_due('no-such-survey');
  foreach bad in array array[
    '{}', '[]', '"x"',
    '{"book":"book-1"}',              -- an answer must be a list
    '{"book":[]}',                    -- an empty answer
    '{"book":[1]}',                   -- not an option id
    '{"book":["Book 1"]}',            -- not an option id
    '{"book":["book-1","book-1"]}',   -- twice the same
    '{"Which book?":["book-1"]}'      -- not a question id
  ]::jsonb[] loop
    begin
      perform public.submit_survey('book-2026', bad);
      raise exception 'accepted: %', bad;
    exception when invalid_parameter_value then null;
    end;
  end loop;
  foreach bad in array array['[]', '{"easier":""}', '{"easier":"   "}', '{"easier":["x"]}', '{"Easier!":"x"}',
    jsonb_build_object('easier', repeat('x', 1001))::text]::jsonb[] loop
    begin
      perform public.submit_survey('book-2026', '{"book":["book-1"]}', bad);
      raise exception 'accepted notes: %', bad;
    exception when invalid_parameter_value then null;
    end;
  end loop;
  begin
    perform public.submit_survey('no-such-survey', '{"book":["book-1"]}');
    raise exception 'an unknown survey was accepted';
  exception when invalid_parameter_value then null;
  end;
  assert public.survey_due('book-2026'), 'a refused send does not count as answered';

  assert public.submit_survey('book-2026', '{"book":["book-1"],"most-used":["flashcards","quiz"]}', '{"easier":"  Words stay  "}', true);
  assert not public.survey_due('book-2026'), 'asked once';
  assert not public.submit_survey('book-2026', '{"book":["book-2"]}'), 'a second send changes nothing';
  assert (public.export_my_data() -> 'surveys_answered') = '["book-2026"]'::jsonb, 'the export says which surveys were answered';
end;
$$;

-- Words without a yes stay private; an answer without words has no permission to keep.
select set_config('request.jwt.claims', '{"sub":"fe000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
do $$ begin
  assert public.submit_survey('book-2026', '{"book":["none"]}', '{}', true);
end; $$;
reset role;

do $$
begin
  assert (select count(*) from private.survey_responses where survey = 'book-2026' and answers ->> 'book' in ('["book-1"]', '["none"]')) = 2;
  assert (select notes = '{"easier":"Words stay"}' and may_quote and week = date_trunc('week', now() at time zone 'Asia/Taipei')::date
    from private.survey_responses where answers -> 'book' = '["book-1"]');
  assert (select may_quote is null from private.survey_responses where answers -> 'book' = '["none"]');
end;
$$;

-- A closed survey asks nobody.
update private.surveys set is_open = false where id = 'book-2026';
delete from private.survey_learners where user_id = 'fe000000-0000-4000-8000-000000000001';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"fe000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
do $$ begin assert not public.survey_due('book-2026'); end; $$;
reset role;

set local role anon;
do $$
begin
  perform public.submit_survey('book-2026', '{"book":["book-1"]}');
  raise exception 'a signed-out request was accepted';
exception when insufficient_privilege then null;
end;
$$;
reset role;

-- Deleting the account removes that it answered and leaves the anonymous answers (Privacy §6).
delete from auth.users where id::text like 'fe000000-%';
do $$
begin
  assert not exists (select 1 from private.survey_learners where user_id::text like 'fe000000-%');
  assert (select count(*) from private.survey_responses where answers ->> 'book' in ('["book-1"]', '["none"]')) = 2;
end;
$$;

rollback;
