-- Settings save that refuses an out-of-date write (expand only: the previous app version keeps writing the row with
-- its plain upsert, which this does not change).
--
-- Why: user_profiles.settings is one object (saved words, grammar and lesson progress, study days, test scores,
-- profile). The app checked whether another device had saved since it last looked, then wrote without a condition,
-- so a save from a second device in between was overwritten: a word removed on the phone could come back, a reset
-- could be undone (UI and speed audit, 2026-12-13).
--
-- public.save_profile_settings(settings, expected_updated_at): writes the caller's settings only while the row's
--   updated_at is still the one the device last saw (the server stamps it on every write, see
--   touch_user_profile_updated_at). Returns {saved, updated_at}: saved true with the new stamp, or saved false with
--   the current stamp, and then the app pulls, merges with its own rules and tries again. The UPDATE re-checks its
--   condition on the newest row after waiting for a concurrent write, so two saves can never both pass.
--   A missing row is created whatever the device expected: there is nothing on the server to overwrite.
--   Security invoker: the same row policies as the direct upsert (owner only, school-beta checks) apply.

begin;

create function public.save_profile_settings(p_settings jsonb, p_expected_updated_at timestamptz)
returns jsonb
language plpgsql volatile security invoker set search_path = '' as $$
declare
  me uuid := auth.uid();
  stamped timestamptz;
begin
  if me is null then raise sqlstate 'PT401' using message = 'Sign in required.'; end if;
  if p_settings is null or jsonb_typeof(p_settings) <> 'object' then
    raise exception using errcode = '22023', message = 'Settings must be an object.';
  end if;

  update public.user_profiles p set settings = p_settings
    where p.id = me and p.updated_at is not distinct from p_expected_updated_at
    returning p.updated_at into stamped;
  if found then return jsonb_build_object('saved', true, 'updated_at', stamped); end if;

  insert into public.user_profiles (id, settings) values (me, p_settings)
    on conflict (id) do nothing
    returning updated_at into stamped;
  if found then return jsonb_build_object('saved', true, 'updated_at', stamped); end if;

  select p.updated_at into stamped from public.user_profiles p where p.id = me;
  return jsonb_build_object('saved', false, 'updated_at', stamped);
end;
$$;

revoke all on function public.save_profile_settings(jsonb, timestamptz) from public, anon;
grant execute on function public.save_profile_settings(jsonb, timestamptz) to authenticated;

commit;
