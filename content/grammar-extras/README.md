# What a grammar point has beyond the printed page

`book-N/lesson-NN.json`, keyed by grammar page id: `mistake` (the "Watch out" panel) and `items` (our own exercise items, shown after the book's). `content/reading-questions/book-N.json`, keyed by reading id: three questions after a reading. `npm run content:export` merges both into the packs; `npm run content:validate` and `tests/content/grammarExtras.test.ts` check them.

## The rule that matters most

**A wrong sentence is wrong for every teacher in Taiwan.** Say it aloud in a real situation: if anybody here would say it and mean the English under it, choose another mistake. 我看菜單一下 and 雖然很貴，我很喜歡 passed two readers and are ordinary speech here; a third caught them.

## `mistake`: Watch out

- The mistake learners really make with this point, best from their own language (English, Indonesian, Vietnamese word order; a word their language leaves out; one word there for two here).
- `wrong` and `right` differ in one word, marked by `wrongAt` / `rightAt`: it moves, is swapped, is missing or is too much. At most 11 characters between commas.
- `why`: one line, what to do, true for Chinese in general. No "never" where there are everyday exceptions.

## `fix`: Fix the mistake

- Another sentence than the panel above it and the book's exercise; if the point has two typical mistakes, the other one.
- 3–8 word tiles. Try the moved word in every gap: only one may be right. Two neighbours in the wrong order may be repaired by moving either one (the app accepts both), but any other second repair needs a new sentence (六個人坐得下 beside 坐得下六個人).
- A trap is really wrong there, and right somewhere else. Its reason must hold in general.
- `hint` is read after "X is fine there." and "Not there.": it gives the rule without naming the wrong word in Chinese. `successNote` is read after "Right.".

## Listening item

- A stretch of the book's own recording, 4–14 characters, where the point itself is heard and the piece makes sense alone. No clip that fits: no item.
- The extra tile sounds alike, means nearly the same or is the opposite. When it would fit too, the reason says "it isn't what was said".

## Questions after a reading

- From the book's own questions, in the order of the text, at least one *why* or *how*. Three short answers of one kind; the wrong ones are believable and clearly false for a careful reader. `proof` is the clause or two that says so, `clue` the telling words in it.

## Words

Only words taught up to that lesson part (`tests/content/grammarPracticeVocabulary.test.ts` for exercises), Taiwan usage, the book's pinyin (yíxià, bú tài). A second person reads every new piece as a strict teacher before it ships. The English also goes to `content/help/` (`npm run help:export` names what is missing).
