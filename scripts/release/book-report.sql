-- Numbers worth showing the makers of the Modern Chinese books: how much learners use the app to study them, since the
-- app opened (read-only). Combined counts only: lesson and word rows need 5 or more learners, and there is never an
-- account id, name or email. Study time is time spent answering cards (at most 5 minutes a card), so reading, grammar
-- pages and listening come on top and are not measured. Answers older than 180 days are kept as day counts only
-- (user_review_days): they count as answers and study days, but no longer have a book, lesson or time.
-- Run by .github/workflows/learner-report.yml; output is one JSON object for scripts/release/bookReport.mjs.
with
t as (select (now() at time zone 'Asia/Taipei')::date as today),
ev as (
  select e.user_id, e.card_id, (e.reviewed_at at time zone 'Asia/Taipei')::date as day,
         substring(e.card_id from '^B(\d)L\d+') as book, substring(e.card_id from '^B\dL(\d+)')::int as lesson,
         coalesce(e.payload->>'source', 'unknown') as source,
         -- As in learner-report.sql: tones and writing don't say whether the word was known; practice rounds repeat.
         case when e.payload->>'quality' ~ '^[0-5]$' and coalesce(e.payload->>'source', '') not in ('tones', 'writing')
              and coalesce(e.payload->>'practiceOnly', 'false') <> 'true'
              -- A lesson test logs only its misses (learner-report.sql, test_miss).
              and not coalesce(e.payload->>'source' = 'quiz' and e.payload->>'durationMs' = '0'
                and coalesce(e.payload->>'sessionId', '') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$', false)
              then (e.payload->>'quality')::int end as quality,
         least(greatest(coalesce(case when e.payload->>'durationMs' ~ '^\d+(\.\d+)?$' then (e.payload->>'durationMs')::numeric end, 0), 0), 300000) as ms
  from public.user_review_events e
),
old as (select user_id, (last_at at time zone 'Asia/Taipei')::date as day, count from public.user_review_days),
study_days as (select user_id, day from ev union select user_id, day from old),
per_learner as (select user_id, count(*) as days, min(day) as first_day, max(day) as last_day from study_days group by 1),
per_time as (select user_id, sum(ms) / 60000.0 as minutes from ev group by 1),
known as (select user_id, count(*) as words from public.user_card_progress where learned_at is not null and card_id ~ '^B\dL\d+' group by 1),
weeks as (select date_trunc('week', day)::date as week, count(distinct user_id) as learners from study_days, t
          where day < date_trunc('week', t.today)::date and day >= t.today - 100 group by 1),
lessons as (select book, lesson, count(distinct user_id) as learners, count(*) as answers, sum(ms) / 3600000.0 as hours
            from ev where book is not null group by 1, 2 having count(distinct user_id) >= 5),
cards as (select card_id, book, count(distinct user_id) as learners, count(quality) as answers,
                 round(100.0 * count(*) filter (where quality >= 3) / nullif(count(quality), 0)) as right_pct
          from ev where book is not null group by 1, 2 having count(distinct user_id) filter (where quality is not null) >= 5 and count(quality) >= 20),
ranked as (select *, row_number() over (partition by book order by right_pct, answers desc) as place from cards)
select jsonb_build_object(
  'today', (select today from t),
  'first_day', (select min(first_day) from per_learner),
  'accounts', (select count(*) from auth.users),
  'learners', (select count(*) from per_learner),
  'learners_month', (select count(distinct user_id) from study_days, t where day >= t.today - 30 and day < t.today),
  'answers', (select count(*) from ev) + (select coalesce(sum(count), 0) from old),
  'study_days', (select count(*) from study_days),
  'hours', (select round(coalesce(sum(minutes), 0) / 60) from per_time),
  'median_minutes', (select round(percentile_cont(0.5) within group (order by minutes)::numeric) from per_time),
  -- Of learners who started 2 or more weeks ago: still studying 2 weeks after their first day.
  'started_two_weeks_ago', (select count(*) from per_learner, t where first_day <= t.today - 14),
  'stayed_two_weeks', (select count(*) from per_learner, t where first_day <= t.today - 14 and last_day >= first_day + 14),
  'five_days', (select count(*) from per_learner where days >= 5),
  'words_learned', (select coalesce(sum(words), 0) from known),
  'learners_100_words', (select count(*) from known where words >= 100),
  'median_words', (select percentile_cont(0.5) within group (order by words) from known),
  'weeks', (select coalesce(jsonb_agg(jsonb_build_object('week', week, 'learners', learners) order by week), '[]'::jsonb) from weeks),
  'sources', (select coalesce(jsonb_object_agg(source, n), '{}'::jsonb) from (select source, count(*) n from ev group by 1) s),
  'books', (select coalesce(jsonb_agg(jsonb_build_object('book', book, 'learners', learners, 'answers', answers, 'hours', round(hours)) order by book), '[]'::jsonb)
            from (select book, count(distinct user_id) learners, count(*) answers, sum(ms) / 3600000.0 hours from ev where book is not null group by 1 having count(distinct user_id) >= 5) b),
  'lessons', (select coalesce(jsonb_agg(jsonb_build_object('book', book, 'lesson', lesson, 'learners', learners, 'answers', answers) order by book, lesson), '[]'::jsonb) from lessons),
  'hard_cards', (select coalesce(jsonb_agg(jsonb_build_object('card', card_id, 'book', book, 'learners', learners, 'answers', answers, 'right_pct', right_pct) order by book, place), '[]'::jsonb)
                 from ranked where place <= 10)
);
