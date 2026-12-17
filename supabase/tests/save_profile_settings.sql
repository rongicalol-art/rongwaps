-- Run after 20261217120000. All synthetic fixtures roll back.
-- supabase db query --file supabase/tests/save_profile_settings.sql   (local or staging)
begin;

do $$
begin
  assert not has_function_privilege('anon', 'public.save_profile_settings(jsonb, timestamptz)', 'EXECUTE');
  assert has_function_privilege('authenticated', 'public.save_profile_settings(jsonb, timestamptz)', 'EXECUTE');
  assert (select proconfig from pg_proc where oid = 'public.save_profile_settings(jsonb, timestamptz)'::regprocedure) = array['search_path=""'];
  assert not (select prosecdef from pg_proc where oid = 'public.save_profile_settings(jsonb, timestamptz)'::regprocedure), 'runs as the caller, under the row policies';
end;
$$;

insert into auth.users (id, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  ('fa000000-0000-4000-8000-000000000001', 's999999999971@stu.edu.tw', now(), '{"provider":"google"}', '{}'),
  ('fa000000-0000-4000-8000-000000000002', 's999999999972@stu.edu.tw', now(), '{"provider":"google"}', '{}');
insert into auth.identities (user_id, provider_id, provider, identity_data)
select u.id, 'settings-test-' || u.id, 'google',
  jsonb_build_object('sub', 'settings-test-' || u.id, 'email', u.email, 'email_verified', true, 'custom_claims', jsonb_build_object('hd', 'stu.edu.tw'))
from auth.users u where u.id::text like 'fa000000-%';
-- Learner 2 starts with no profile row at all.
delete from public.user_profiles where id = 'fa000000-0000-4000-8000-000000000002';
-- The whole test is one transaction, where now() stands still: give the row an older stamp with the stamping
-- trigger off, so the first save below moves it (rolled back with everything else).
alter table public.user_profiles disable trigger user_profiles_touch_updated_at;
update public.user_profiles set settings = '{"favorites":["old"]}', updated_at = '2026-11-01T00:00:00Z'
  where id = 'fa000000-0000-4000-8000-000000000001';
alter table public.user_profiles enable trigger user_profiles_touch_updated_at;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"fa000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'fa000000-0000-4000-8000-000000000001', true);
do $$
declare
  seen timestamptz := (select updated_at from public.user_profiles where id = auth.uid());
  first jsonb;
  stale jsonb;
  again jsonb;
begin
  assert seen = '2026-11-01T00:00:00Z';
  first := public.save_profile_settings('{"favorites":["old","phone"]}', seen);
  assert (first->>'saved')::boolean, 'a save from the latest copy is taken';
  assert (first->>'updated_at')::timestamptz = (select updated_at from public.user_profiles where id = auth.uid()), 'it answers the new stamp';

  -- A second device still holding the first stamp is refused and nothing changes.
  stale := public.save_profile_settings('{"favorites":["old","laptop"]}', seen);
  assert not (stale->>'saved')::boolean, 'a save from an older copy is refused';
  assert (stale->>'updated_at') = (first->>'updated_at'), 'the refusal names the current stamp';
  assert (select settings->'favorites' from public.user_profiles where id = auth.uid()) = '["old","phone"]'::jsonb, 'the newer copy stays';
  assert not (public.save_profile_settings('{"favorites":[]}', null)->>'saved')::boolean, 'no stamp is not a wildcard';

  -- After merging, the second device names the current stamp and is taken.
  again := public.save_profile_settings('{"favorites":["old","phone","laptop"]}', (stale->>'updated_at')::timestamptz);
  assert (again->>'saved')::boolean;
  assert (select settings->'favorites' from public.user_profiles where id = auth.uid()) = '["old","phone","laptop"]'::jsonb;

  begin
    perform public.save_profile_settings('[]', null);
    raise exception 'accepted a non-object';
  exception when invalid_parameter_value then null;
  end;
end;
$$;

-- A missing row is created whatever stamp the device names, and only for the caller.
select set_config('request.jwt.claims', '{"sub":"fa000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
select set_config('request.jwt.claim.sub', 'fa000000-0000-4000-8000-000000000002', true);
do $$
begin
  assert (public.save_profile_settings('{"favorites":["new"]}', '2026-11-01T00:00:00Z')->>'saved')::boolean, 'a missing row is created';
  assert (select settings->'favorites' from public.user_profiles where id = auth.uid()) = '["new"]'::jsonb;
  assert (select count(*) from public.user_profiles where id = 'fa000000-0000-4000-8000-000000000001') = 0, 'another learner''s row is not visible';
end;
$$;

reset role;
do $$ begin
  assert (select settings->'favorites' from public.user_profiles where id = 'fa000000-0000-4000-8000-000000000001') = '["old","phone","laptop"]'::jsonb,
    'learner 2 never touched learner 1''s row';
end $$;

rollback;
