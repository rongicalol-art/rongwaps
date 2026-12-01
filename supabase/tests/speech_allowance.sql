-- Run after 20261201120000. All synthetic fixtures roll back.
-- supabase db query --file supabase/tests/speech_allowance.sql   (local or staging)
-- Parallel requests: tests/e2e/speech.spec.ts.
begin;

do $$
declare
  held text;
begin
  foreach held in array array['private.speech_settings', 'private.speech_learner_days', 'private.speech_days'] loop
    assert not has_table_privilege('anon', held, 'SELECT, INSERT, UPDATE, DELETE'), held;
    assert not has_table_privilege('authenticated', held, 'SELECT, INSERT, UPDATE, DELETE'), held;
    assert (select relrowsecurity from pg_class where oid = held::regclass), held;
  end loop;
  assert not has_function_privilege('anon', 'public.take_speech_allowance(integer)', 'EXECUTE');
  assert has_function_privilege('authenticated', 'public.take_speech_allowance(integer)', 'EXECUTE');
  assert (select proconfig from pg_proc where oid = 'public.take_speech_allowance(integer)'::regprocedure) = array['search_path=""'];
  assert (select count(*) from pg_proc where proname = 'take_speech_allowance') = 1, 'no other version takes an account';
  assert exists (select 1 from cron.job where jobname = 'delete-old-speech-counts');
  -- The owner's limits (2026-12-01): 31 full days stay under the free Azure month of 500,000.
  assert (select array_agg(column_default::text order by column_name) from information_schema.columns
    where table_schema = 'private' and table_name = 'speech_settings' and column_name in ('app_characters', 'learner_characters', 'learner_clips'))
    = array['16000', '5000', '200'];
end;
$$;

insert into auth.users (id, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  ('fe000000-0000-4000-8000-000000000001', 's999999999961@stu.edu.tw', now(), '{"provider":"google"}', '{}'),
  ('fe000000-0000-4000-8000-000000000002', 's999999999962@stu.edu.tw', now(), '{"provider":"google"}', '{}'),
  ('fe000000-0000-4000-8000-000000000003', 'outsider@example.invalid', now(), '{"provider":"email"}', '{}');
insert into auth.identities (user_id, provider_id, provider, identity_data)
select u.id, 'speech-test-' || u.id, 'google',
  jsonb_build_object('sub', 'speech-test-' || u.id, 'email', u.email, 'email_verified', true, 'custom_claims', jsonb_build_object('hd', 'stu.edu.tw'))
from auth.users u where u.id in ('fe000000-0000-4000-8000-000000000001', 'fe000000-0000-4000-8000-000000000002');

-- Today's app-wide row may hold real counts on staging; start from none. Rolled back.
delete from private.speech_days;
update private.speech_settings set learner_clips = 3, learner_characters = null, app_characters = null;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"fe000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
do $$
declare
  bad integer;
begin
  assert public.take_speech_allowance(10) and public.take_speech_allowance(10) and public.take_speech_allowance(10);
  assert not public.take_speech_allowance(10), 'the fourth clip is over the limit of three';
  foreach bad in array array[0, -5, 1001, null] loop
    begin
      perform public.take_speech_allowance(bad);
      raise exception 'accepted: %', bad;
    exception when invalid_parameter_value then null;
    end;
  end loop;
  begin
    perform 1 from private.speech_learner_days;
    raise exception 'a learner read the counts';
  exception when insufficient_privilege then null;
  end;
end;
$$;

-- Another learner has their own count.
select set_config('request.jwt.claims', '{"sub":"fe000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
do $$ begin assert public.take_speech_allowance(10), 'one learner''s limit never reaches another'; end; $$;

-- An account without access, and no sign-in at all.
select set_config('request.jwt.claims', '{"sub":"fe000000-0000-4000-8000-000000000003","role":"authenticated"}', true);
do $$
begin
  perform public.take_speech_allowance(10);
  raise exception 'an account without access was counted';
exception when insufficient_privilege then null;
end;
$$;
set local role anon;
do $$
begin
  perform public.take_speech_allowance(10);
  raise exception 'a signed-out request was accepted';
exception when insufficient_privilege then null;
end;
$$;
reset role;

do $$
begin
  assert (select (clips, characters) from private.speech_learner_days where user_id = 'fe000000-0000-4000-8000-000000000001') = (3, 30),
    'a refused clip is not counted';
  assert (select (clips, characters) from private.speech_learner_days where user_id = 'fe000000-0000-4000-8000-000000000002') = (1, 10);
  assert (select (clips, characters) from private.speech_days) = (4, 40), 'the app-wide row adds up every learner';
end;
$$;

-- The character limits, once set.
update private.speech_settings set learner_clips = 200, learner_characters = 100, app_characters = 150;
set local role authenticated;
do $$
begin
  perform set_config('request.jwt.claims', '{"sub":"fe000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
  assert public.take_speech_allowance(70), 'exactly at the learner''s characters';
  assert not public.take_speech_allowance(1), 'one character past the learner''s share';
  perform set_config('request.jwt.claims', '{"sub":"fe000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
  assert not public.take_speech_allowance(41), 'past the app''s day (110 of 150 used)';
  assert public.take_speech_allowance(40), 'a smaller clip still fits';
end;
$$;
reset role;
do $$
begin
  assert (select (clips, characters) from private.speech_days) = (6, 150), 'a clip refused by the app''s limit is counted nowhere';
  assert (select (clips, characters) from private.speech_learner_days where user_id = 'fe000000-0000-4000-8000-000000000002') = (2, 50);
end;
$$;

-- Without its settings the counter refuses instead of counting without limits.
delete from private.speech_settings;
set local role authenticated;
do $$ begin assert not public.take_speech_allowance(1); end; $$;
reset role;

-- Counts go with the account; the app-wide totals hold nothing about it.
delete from auth.users where id = 'fe000000-0000-4000-8000-000000000001';
do $$
begin
  assert not exists (select 1 from private.speech_learner_days where user_id = 'fe000000-0000-4000-8000-000000000001');
end;
$$;

rollback;
