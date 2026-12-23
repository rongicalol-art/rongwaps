-- The learner survey's answers for the owner's private report (read-only): how many finished it, how often each option
-- was picked, how often per book, and the words people typed with whether they may be shown to the book's makers.
-- Nothing here is linked to an account (supabase/migrations/20261223120000_learner_survey.sql). A book's own split is
-- listed only when 5 or more of its learners answered. Run by .github/workflows/learner-report.yml; one JSON array,
-- one entry per survey.
with picks as (
  select r.id, r.survey, q.key as question, o.value as option, r.answers -> 'book' ->> 0 as book
  from private.survey_responses r, jsonb_each(r.answers) q, jsonb_array_elements_text(q.value) o
), books as (
  select survey, answers -> 'book' ->> 0 as book, count(*) as n from private.survey_responses group by 1, 2 having count(*) >= 5
)
select coalesce(jsonb_agg(jsonb_build_object(
  'survey', s.id, 'open', s.is_open,
  'answered', (select count(*) from private.survey_responses r where r.survey = s.id),
  'weeks', (select coalesce(jsonb_object_agg(week, n), '{}'::jsonb) from (select week, count(*) n from private.survey_responses r where r.survey = s.id group by 1) w),
  -- People who answered the question (one person may pick several options, so options can add up to more).
  'asked', (select coalesce(jsonb_object_agg(question, n), '{}'::jsonb) from (select question, count(distinct id) n from picks p where p.survey = s.id group by 1) a),
  'picks', (select coalesce(jsonb_agg(jsonb_build_object('q', question, 'o', option, 'n', n)), '[]'::jsonb)
            from (select question, option, count(*) n from picks p where p.survey = s.id group by 1, 2) c),
  'books', (select coalesce(jsonb_object_agg(book, n), '{}'::jsonb) from books b where b.survey = s.id),
  'by_book', (select coalesce(jsonb_agg(jsonb_build_object('book', book, 'q', question, 'o', option, 'n', n)), '[]'::jsonb)
              from (select p.book, question, option, count(*) n from picks p join books b on b.survey = p.survey and b.book = p.book
                    where p.survey = s.id and question <> 'book' group by 1, 2, 3) c),
  'words', (select coalesce(jsonb_agg(jsonb_build_object('q', n.key, 'text', n.value, 'may_quote', r.may_quote) order by n.key, r.may_quote desc, n.value), '[]'::jsonb)
            from private.survey_responses r, jsonb_each_text(r.notes) n where r.survey = s.id)
) order by s.id), '[]'::jsonb)
from private.surveys s;
