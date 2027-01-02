-- A short learner survey inside the app (expand only: the previous app version never touches any of this).
--
-- The answers and the account are kept apart on purpose, because the app tells learners no names are saved:
--   private.survey_responses: one row per finished survey. No account, no time, only the week it came in, so a row
--     can't be matched to a learner's study times. `answers` is {question id: [option ids]}; `notes` holds the words a
--     learner typed and `may_quote` whether those words may be shown to the people who made the book (null: none
--     typed). The questions live in shared/learnerSurvey.json, so changing them needs no migration.
--   private.survey_learners: only that an account has answered, so it is never asked twice. It goes with the account;
--     the anonymous answers stay (Privacy §6).
-- private.surveys: the surveys that exist. `is_open = false` stops asking at once, without an app release.
-- survey_due(survey): whether to ask this learner: open, not answered yet, and they have studied on 3 different days
--   (a newer learner can't judge the app). Not due is also the answer for an unknown survey.
-- submit_survey(...): the only way in. A second send of the same learner changes nothing and returns false, so the
--   app can retry a send that may already have arrived.
-- scripts/release/survey-answers.sql reads the answers for the owner's private report.

begin;

create table private.surveys (
  id text primary key check (id ~ '^[a-z0-9-]{1,40}$'),
  is_open boolean not null default true
);
create table private.survey_learners (
  user_id uuid not null references auth.users (id) on delete cascade,
  survey text not null references private.surveys (id),
  primary key (user_id, survey)
);
create table private.survey_responses (
  id uuid primary key default gen_random_uuid(),
  survey text not null references private.surveys (id),
  week date not null default date_trunc('week', now() at time zone 'Asia/Taipei')::date,
  answers jsonb not null,
  notes jsonb not null default '{}'::jsonb,
  may_quote boolean
);
create index survey_responses_survey on private.survey_responses (survey);

alter table private.surveys enable row level security;
alter table private.survey_learners enable row level security;
alter table private.survey_responses enable row level security;
revoke all on private.surveys, private.survey_learners, private.survey_responses from public, anon, authenticated;

insert into private.surveys (id) values ('book-2026');

create function public.survey_due(p_survey text)
returns boolean language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
begin
  if me is null then raise sqlstate 'PT401' using message = 'Sign in required.'; end if;
  if not private.has_school_beta_access() then raise exception 'School beta access required' using errcode = '42501'; end if;
  if not exists (select 1 from private.surveys s where s.id = p_survey and s.is_open)
    or exists (select 1 from private.survey_learners l where l.user_id = me and l.survey = p_survey) then
    return false;
  end if;
  return (
    select count(*) >= 3 from (
      select (e.reviewed_at at time zone 'Asia/Taipei')::date as day from public.user_review_events e where e.user_id = me
      union
      select d.day from public.user_review_days d where d.user_id = me
    ) days
  );
end;
$$;

create function public.submit_survey(p_survey text, p_answers jsonb, p_notes jsonb default '{}'::jsonb, p_may_quote boolean default null)
returns boolean language plpgsql volatile security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  entry record;
  words jsonb := '{}'::jsonb;
begin
  if me is null then raise sqlstate 'PT401' using message = 'Sign in required.'; end if;
  if not private.has_school_beta_access() then raise exception 'School beta access required' using errcode = '42501'; end if;
  -- A survey closed while someone was answering still takes their answers.
  if not exists (select 1 from private.surveys s where s.id = p_survey) then
    raise exception using errcode = '22023', message = 'Unknown survey.';
  end if;
  if p_answers is null or jsonb_typeof(p_answers) <> 'object' or p_notes is null or jsonb_typeof(p_notes) <> 'object' then
    raise exception using errcode = '22023', message = 'Invalid survey answers.';
  end if;
  if (select count(*) from jsonb_object_keys(p_answers)) not between 1 and 30
    or (select count(*) from jsonb_object_keys(p_notes)) > 5 then
    raise exception using errcode = '22023', message = 'Invalid survey answers.';
  end if;
  -- One check at a time: SQL doesn't promise to evaluate an OR left to right, so nothing is read before its type check.
  for entry in select key, value from jsonb_each(p_answers) loop
    if entry.key !~ '^[a-z0-9-]{1,40}$' or jsonb_typeof(entry.value) <> 'array' then
      raise exception using errcode = '22023', message = 'Invalid survey answers.';
    end if;
    if jsonb_array_length(entry.value) not between 1 and 12
      or exists (select 1 from jsonb_array_elements(entry.value) o where jsonb_typeof(o) <> 'string' or o #>> '{}' !~ '^[a-z0-9-]{1,40}$')
      or (select count(distinct o) from jsonb_array_elements(entry.value) o) <> jsonb_array_length(entry.value) then
      raise exception using errcode = '22023', message = 'Invalid survey answers.';
    end if;
  end loop;
  for entry in select key, value from jsonb_each(p_notes) loop
    if entry.key !~ '^[a-z0-9-]{1,40}$' or jsonb_typeof(entry.value) <> 'string' then
      raise exception using errcode = '22023', message = 'Invalid survey answers.';
    end if;
    if char_length(btrim(entry.value #>> '{}')) not between 1 and 1000 then
      raise exception using errcode = '22023', message = 'Invalid survey answers.';
    end if;
    words := words || jsonb_build_object(entry.key, btrim(entry.value #>> '{}'));
  end loop;

  insert into private.survey_learners (user_id, survey) values (me, p_survey) on conflict do nothing;
  if not found then return false; end if;
  -- Permission only ever belongs to words: without any, there is nothing it could apply to.
  insert into private.survey_responses (survey, answers, notes, may_quote)
  values (p_survey, p_answers, words, case when words <> '{}'::jsonb then coalesce(p_may_quote, false) end);
  return true;
end;
$$;

revoke all on function public.survey_due(text) from public, anon;
revoke all on function public.submit_survey(text, jsonb, jsonb, boolean) from public, anon;
grant execute on function public.survey_due(text) to authenticated;
grant execute on function public.submit_survey(text, jsonb, jsonb, boolean) to authenticated;

-- The account export lists which surveys the account answered (that is all the account keeps of them).
do $export$
declare
  body text := pg_get_functiondef('public.export_my_data()'::regprocedure);
begin
  if position('''blocked_people''' in body) = 0 then raise exception 'export_my_data changed; update this migration'; end if;
  body := replace(body, '''blocked_people''',
    '''surveys_answered'', COALESCE((SELECT jsonb_agg(l.survey ORDER BY l.survey) FROM private.survey_learners l WHERE l.user_id = uid), ''[]''::jsonb),
        ''blocked_people''');
  execute body;
end;
$export$;

notify pgrst, 'reload schema';
commit;
