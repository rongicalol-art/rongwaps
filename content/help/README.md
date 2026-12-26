# The app in the learner's language

A learner can choose Bahasa Indonesia or Tiếng Việt instead of English (Settings → App language; a device set to one of them is asked once). Everything is written in English first, and a text without a translation stays English. There are three parts:

| Part | Its translations | How it gets there |
| --- | --- | --- |
| Lessons: word meanings, sentences, explanations | `<language>/book-N.json` here | `src/services/helpLanguage.ts` changes a pack as it loads |
| Dictionary | `<language>/dictionary*.tsv`, `characters*.tsv`, `dictionary-examples.json` here | the build makes a second set of dictionary files, `/data/help/<language>/` |
| Buttons, menus, messages | `src/data/interface/<language>.json` | `src/lib/interface/` changes a text as React shows it |

## Lessons

- `<language>/book-N.json`: `words` (course word id → meaning, without the measure word, which the exporter adds) and `text` (English → translation, exactly as it stands in the pack). Titles like "Reading · Meeting New Friends" are looked up part by part.
- After a change to a finished book's English, or here: `npm run help:export`. It writes `public/data/help/` and lists what is still in English and what is no longer used. `tests/content/helpLanguages.test.ts` keeps the gap small.
- Books 1 and 2 are covered completely; Books 3 and 4 only with their words, so a quiz never gives an answer away by its language. Still in English everywhere: the lines and questions of a lesson test (they stay behind its "English" switch), memory hooks, picture descriptions.
- A text that stands in two books is translated once, in either file.
- The export makes three files of a book, so a screen loads no more than it shows: `cards-N` (the words and the sentences on their cards), `lessons-N` (grammar and readings) and `tests-N` (the reasons after a lesson test). A card's sentences come from every book, so "Show more examples" loads the cards' files of all of them.

## Dictionary

- `dictionary.tsv` (one line per dictionary row, one field per English sense) and `characters.tsv` are made by `scripts/dictionary/alignDictionaryHelp.py` from two free dictionaries, CC-CIDICT for Indonesian and CVDICT for Vietnamese (both CC BY-SA 4.0, like CC-CEDICT, so these files are too; credited in `SourcesContent.tsx`). Don't edit them by hand.
- `dictionary-own.tsv` and `characters-own.tsv` are ours and win: corrections, and what the free dictionaries lack. A sense is named by row id, place and English text; when that English changes, the line is no longer used and `tests/content/dictionaryHelp.test.ts` says so.
- `dictionary-examples.json`: example sentences and grammar titles on the word page that are not already in a book file.
- `scripts/performance/dictionaryHelp.ts` builds the files the app reads. Nothing built is committed.

## Buttons, menus and messages

- Write the English in the component as always. Then add it to both `src/data/interface/id.json` and `vi.json`, in alphabetical order. `tests/unit/interfaceLanguages.test.ts` lists what is missing.
- A key is the English text with places for what changes: `#` a number, `字` Chinese, `*` anything else (a name, a date), `<a>` an element inside the sentence. "Lesson # test", "Remove *?", "Type <a> or <b>". The translation has the same places, in any order.
- One English text that needs a second translation somewhere: `say('Got it', 'card')`, key `Got it (card)`.
- `say()` also for text React never shows (a page title, a share message). `translate="no"` on an element with a person's own words (a chat line, a name), so they are never looked up.

## How it should read

- Translate the Chinese; the English is a help. It must be what a native speaker would say in that situation.
- An explanation that compares with English compares with the learner's language instead, or just gives the Chinese rule.
- Word meanings are as short as the English; two words of a book never have the same meaning when their English differs, because the quiz shows meanings as answers. A race is planned on the English meanings, so players who read in different languages get the same questions (`src/utils/vocabulary/sharedQuiz.ts`).
- Chinese and pinyin inside a text, `A:` / `B:`, names and numbers stay.

| | Indonesian | Vietnamese |
| --- | --- | --- |
| You (explanations) | kamu | bạn |
| Friends | aku / kamu | mình / bạn |
| 您, clerk to customer | Anda | quý khách, anh / chị |
| 先生 / 太太 / 小姐 | Pak / Bu / Nona | anh, ông / bà, cô / cô |
| verb, noun, adjective | kata kerja, kata benda, kata sifat | động từ, danh từ, tính từ |
| measure word, question word | kata satuan, kata tanya | lượng từ, từ để hỏi |
| subject, object | subjek, objek | chủ ngữ, tân ngữ |
| 中文 | bahasa Mandarin | tiếng Trung |
| 塊, 元 | dolar | Đài tệ (đồng in set phrases) |
| 雞排 | fillet ayam goreng | gà phi lê |
| 打球 | main basket | chơi bóng |
| places in Taiwan | as in English | Đài Bắc, Hoa Liên, Gia Nghĩa, A Lý Sơn, Cao Hùng |
| numbers | 36.000 | 36.000 |

Written and checked by two readers each on 2026-12-25; not yet read by a native speaker outside the team.
