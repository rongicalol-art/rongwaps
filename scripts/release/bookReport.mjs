#!/usr/bin/env node
// Turns the JSON from book-report.sql into the page of numbers for the makers of the books (Markdown, for the owner to
// read first). Usage: node scripts/release/bookReport.mjs <book-report.json> > book-report.md
// Combined numbers only; words come from the generated vocabulary packs.
import { existsSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const n = (value) => Number(value ?? 0);
const big = (value) => n(value).toLocaleString('en-US');
const pct = (part, whole) => (n(whole) ? `${Math.round((n(part) / n(whole)) * 100)}%` : '–');
const day = (iso) => (iso ? new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' }) : '–');
const SOURCES = { flashcards: 'Flashcards', quiz: 'Quizzes', daily: 'Daily review', tones: 'Tones', writing: 'Writing', listening: 'Listening', pinyin: 'Pinyin', practice: 'Missed words again' };

export function bookReport(r, words = new Map()) {
  const out = [
    '# How learners use the app with the Modern Chinese books', '',
    `From ${day(r.first_day)} to ${day(r.today)}. Combined numbers only, never one person.`, '',
    '## In short',
    `- **${big(r.learners)} learners** studied with the app; ${big(r.learners_month)} of them in the last 30 days.`,
    `- **${big(r.answers)} answers** on words from the books, on ${big(r.study_days)} study days in all.`,
    `- **${big(r.hours)} hours** spent answering${r.median_minutes === null || r.median_minutes === undefined ? '' : `; half the learners spent ${big(r.median_minutes)} minutes or more`}. Reading and grammar pages come on top.`,
    `- **${big(r.words_learned)} words learned** in all; ${big(r.learners_100_words)} learners know 100 or more.`,
    `- **${pct(r.stayed_two_weeks, r.started_two_weeks_ago)}** were still studying two weeks after they started (${big(r.stayed_two_weeks)} of ${big(r.started_two_weeks_ago)}); ${big(r.five_days)} studied on 5 or more days.`, '',
    '## By book', '| Book | Learners | Answers | Hours |', '| --- | ---: | ---: | ---: |',
    ...(r.books ?? []).map((b) => `| Book ${b.book} | ${big(b.learners)} | ${big(b.answers)} | ${big(b.hours)} |`), '',
    '## Learners each week', '| Week of | Learners |', '| --- | ---: |', ...(r.weeks ?? []).map((w) => `| ${day(w.week)} | ${big(w.learners)} |`), '',
    '## How they study',
    ...Object.entries(r.sources ?? {}).filter(([key]) => SOURCES[key]).sort((a, b) => b[1] - a[1]).map(([key, count]) => `- ${SOURCES[key]}: ${pct(count, Object.values(r.sources).reduce((sum, v) => sum + n(v), 0))} of answers`), '',
    '## By lesson', 'A lesson shows once 5 or more learners studied it.', '', '| Lesson | Learners | Answers |', '| --- | ---: | ---: |',
    ...(r.lessons ?? []).map((l) => `| Book ${l.book} Lesson ${l.lesson} | ${big(l.learners)} | ${big(l.answers)} |`), '',
    '## Words learners miss most', 'At least 5 learners and 20 answers each. This is the part only the app can tell the book’s makers.', '',
  ];
  for (const book of [...new Set((r.hard_cards ?? []).map((c) => c.book))]) {
    out.push(`**Book ${book}**`);
    for (const c of r.hard_cards.filter((card) => card.book === book)) {
      const word = words.get(c.card);
      out.push(`- ${word ? `${word.traditional} ${word.pinyin} "${word.meaning}"` : c.card} (Lesson ${Number(c.card.match(/^B\dL(\d+)/)?.[1])}): ${c.right_pct}% right, ${big(c.learners)} learners`);
    }
    out.push('');
  }
  return out.join('\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const file = process.argv[2];
  if (!file) { console.error('usage: bookReport.mjs <book-report.json>'); process.exit(2); }
  const words = new Map();
  for (const book of [1, 2, 3, 4]) {
    const path = `public/data/vocabulary/book-${book}.json`;
    if (existsSync(path)) for (const item of JSON.parse(readFileSync(path, 'utf8')).items ?? []) words.set(item.id, item);
  }
  process.stdout.write(`${bookReport(JSON.parse(readFileSync(file, 'utf8')), words)}\n`);
}
