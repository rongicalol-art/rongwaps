#!/usr/bin/env node
// Turns the JSON from survey-answers.sql into Markdown for the owner: every question with counts and shares.
// Usage: node scripts/release/surveyReport.mjs <survey-answers.json> > survey-answers.md
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const share = (part, whole) => (whole ? `${Math.round((part / whole) * 100)}%` : '–');
// Typed words are quoted on one line, so nobody's text can break the page around it.
const oneLine = (text) => String(text).replace(/\s+/g, ' ').replace(/[<>|`]/g, ' ').trim();

export function surveyReport(rows, definition) {
  const out = ['# Learner survey answers', ''];
  if (!rows?.length) return [...out, 'The survey isn’t on this database yet.', ''].join('\n');
  for (const row of rows) {
    const known = row.survey === definition.id ? definition.questions : [];
    out.push(`## ${row.survey}${row.open ? '' : ' (closed)'}`, '', `**${row.answered} people answered.** Shares are of the people who answered that question.`);
    if (row.answered && row.answered < 30) out.push('', 'Fewer than 30 answers so far: a first impression, not yet something to show others.');
    out.push('');
    // Ids no longer in the file (a question taken out later) are still listed, by their id.
    const ids = [...new Set([...known.map((q) => q.id), ...Object.keys(row.asked)])].filter((id) => row.asked[id]);
    const bookIds = Object.keys(row.books).sort();
    const name = (id) => known.find((q) => q.id === 'book')?.options.find((o) => o.id === id)?.label ?? id;
    for (const id of ids) {
      const question = known.find((q) => q.id === id);
      const count = (option, book) => (book ? row.by_book.find((p) => p.book === book && p.q === id && p.o === option)
        : row.picks.find((p) => p.q === id && p.o === option))?.n ?? 0;
      const options = [...new Set([...(question?.options.map((o) => o.id) ?? []), ...row.picks.filter((p) => p.q === id).map((p) => p.o)])];
      const books = id === 'book' ? [] : bookIds;
      out.push(`### ${question?.text ?? id}`, `${row.asked[id]} answered${question?.max ? `, up to ${question.max} picks each` : ''}`, '');
      out.push(`| Answer | People | Share |${books.map((b) => ` ${name(b)} (${row.books[b]}) |`).join('')}`, `| --- | ---: | ---: |${books.map(() => ' ---: |').join('')}`);
      for (const option of options) {
        out.push(`| ${question?.options.find((o) => o.id === option)?.label ?? option} | ${count(option)} | ${share(count(option), row.asked[id])} |${books.map((b) => ` ${share(count(option, b), row.books[b])} |`).join('')}`);
      }
      out.push('');
    }
    for (const [title, words] of [['Words you may show the book’s makers', row.words.filter((w) => w.may_quote)], ['Words to keep private', row.words.filter((w) => !w.may_quote)]]) {
      if (!words.length) continue;
      out.push(`### ${title}`, '');
      for (const w of words) out.push(`- ${known.find((q) => q.id === w.q)?.text ?? w.q} “${oneLine(w.text)}”`);
      out.push('');
    }
  }
  return out.join('\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const file = process.argv[2];
  if (!file) { console.error('usage: surveyReport.mjs <survey-answers.json>'); process.exit(2); }
  const definition = JSON.parse(readFileSync(new URL('../../shared/learnerSurvey.json', import.meta.url), 'utf8'));
  process.stdout.write(`${surveyReport(JSON.parse(readFileSync(file, 'utf8')), definition)}\n`);
}
