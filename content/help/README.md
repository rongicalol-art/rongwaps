# Meanings and explanations in the learner's language

A learner can choose Bahasa Indonesia or Tiếng Việt instead of English (Settings → Language). The packs stay English; `src/services/helpLanguage.ts` puts these files' text in its place while a pack loads. Without a translation the English stays.

- `<language>/book-N.json`: `words` (course word id → meaning, without the measure word, which the exporter adds) and `text` (English → translation, exactly as it stands in the pack). Titles like "Reading · Meeting New Friends" are looked up part by part.
- After a change to Book 2's English, or here: `npm run help:export`. It writes `public/data/help/` and lists what is still in English and what is no longer used. `tests/content/helpLanguages.test.ts` keeps the gap small.
- Book 2 is covered completely; Book 1 only with its words, so a quiz that mixes both books never gives an answer away by its language.
- The short phrases an exercise says beside a translated line are in `src/utils/helpPhrases.ts`.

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
