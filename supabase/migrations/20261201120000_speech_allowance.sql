-- The cloud voice's daily limit, counted in one step (expand only: the previous app version counts in its own
-- storage and never touches any of this).
--
-- Why: the server read a learner's count before asking Azure and wrote it after, so requests sent at the same
-- moment all saw the same count, and one account could use up the free Azure month in an hour or so.
--
-- public.take_speech_allowance(characters): the server calls it, as the learner, before every new clip. One
--   transaction locks the learner's row for today, then today's app-wide row (always in that order), checks every
--   limit and counts the clip, so parallel requests queue and the limit is exact. True: go ahead, it is counted.
--   False: refused, nothing counted. There is no account argument: it counts only the account in the caller's own
--   signed token. Calling it directly, without the server, makes no clip and can only use up the caller's own share.
--   Nothing gives a clip back, because a learner could call that too.
-- private.speech_settings: the limits, one row, changed in the SQL editor without a release (docs/RELEASING.md).
--   learner_clips is the limit from before. The character limits are the owner's pick (2026-12-01): 31 full days of
--   16,000 stay under the free month of 500,000, and 5,000 a learner keeps one account from using up the day. Null: off.
-- private.speech_learner_days: one learner's count for a day (UTC). Deleted after the following day
--   (cron delete-old-speech-counts), and with the account.
-- private.speech_days: the whole app's count for a day, with nothing about who.

begin;

create table private.speech_settings (
  id boolean primary key default true check (id),
  learner_clips integer not null default 200 check (learner_clips >= 0),
  learner_characters integer default 5000 check (learner_characters >= 0),
  app_characters integer default 16000 check (app_characters >= 0),
  updated_at timestamptz not null default now()
);
insert into private.speech_settings default values;

create table private.speech_learner_days (
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null,
  clips integer not null default 0,
  characters integer not null default 0,
  primary key (user_id, day)
);

create table private.speech_days (
  day date primary key,
  clips integer not null default 0,
  characters integer not null default 0
);

alter table private.speech_settings enable row level security;
alter table private.speech_learner_days enable row level security;
alter table private.speech_days enable row level security;
revoke all on private.speech_settings, private.speech_learner_days, private.speech_days from public, anon, authenticated;

-- p_characters: what Azure will count for the clip (server/speech.ts, billedCharacters; about 600 at most).
create function public.take_speech_allowance(p_characters integer) returns boolean
language plpgsql volatile security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  today date := (now() at time zone 'utc')::date;
  limits private.speech_settings;
  mine private.speech_learner_days;
  everyone private.speech_days;
begin
  if me is null then raise sqlstate 'PT401' using message = 'Sign in required.'; end if;
  if not private.has_school_beta_access() then raise exception 'School beta access required' using errcode = '42501'; end if;
  if p_characters is null or p_characters not between 1 and 1000 then
    raise exception using errcode = '22023', message = 'Invalid character count.';
  end if;
  select * into limits from private.speech_settings;
  if not found then return false; end if;

  insert into private.speech_learner_days (user_id, day) values (me, today) on conflict do nothing;
  select * into mine from private.speech_learner_days d where d.user_id = me and d.day = today for update;
  if mine.clips >= limits.learner_clips or mine.characters + p_characters > limits.learner_characters then return false; end if;

  insert into private.speech_days (day) values (today) on conflict do nothing;
  select * into everyone from private.speech_days d where d.day = today for update;
  if everyone.characters + p_characters > limits.app_characters then return false; end if;

  update private.speech_learner_days d set clips = d.clips + 1, characters = d.characters + p_characters
    where d.user_id = me and d.day = today;
  update private.speech_days d set clips = d.clips + 1, characters = d.characters + p_characters where d.day = today;
  return true;
end;
$$;

revoke all on function public.take_speech_allowance(integer) from public, anon, authenticated;
grant execute on function public.take_speech_allowance(integer) to authenticated;

-- 03:55 Taiwan. Today's and yesterday's counts (UTC) stay.
select cron.schedule('delete-old-speech-counts', '55 19 * * *',
  $$delete from private.speech_learner_days where day < (now() at time zone 'utc')::date - 1$$);

notify pgrst, 'reload schema';
commit;
