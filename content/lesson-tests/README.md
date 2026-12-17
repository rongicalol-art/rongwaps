# Lesson tests (TOCFL-style)

Every lesson ends with a **Lesson test**: a 12–15 minute mini TOCFL built from this lesson and earlier ones.
Learners take it like the exam (no right or wrong until the end), see their results, then a **Fix round**
goes through every miss with the answer, pinyin, English and one line on why, and **Scripts & answers** shows the
whole test with its scripts and every answer. This doc is the authoring
contract; the code that enforces it is named in each section.

## How a test runs

- **Order**: 聽力 Listening, then 閱讀 Reading, each opened by a section page. One question per screen (a
  paragraph's blanks share one screen). No going back; Next appears once the screen is answered.
- **Recordings** play on their own, **twice** (TOCFL Novice/Band A; **once** at Band B, `plays: 1`), with no replays. The speaker is a tactile key the
  recording presses: down while a play runs, up between plays, flat once both have played; its face shows what is
  playing (a voice, the long pause, the ding, the question, then each letter). Picture-and-sentences items have no
  speaker: the answer being read presses in. A dialogue's printed question appears when the narrator asks it.
  A dialogue plays its lines, then a **ding** and a pause, then the narrator's question, then the
  answers as "A … B … C …" (`src/screens/lesson-test/testAudioSequence.ts`). In the Fix round the
  recording plays once, the speaker becomes a replay button, and spoken answers play again on tap once
  checked.
- **Results**: Listening and Reading tiles, time, and up to four "to fix" points (earlier lessons named).
  **Pass at 80%** (`LESSON_TEST_PASS`): the Test tab gets a crown and the card shows the best score. The
  test never locks anything; retakes are unlimited.
- **Fix round** (review honey tone): each missed screen again, answers checked, the reason shown; after Check, the
  bottom bar shows why. **Script** opens the recording's lines (each with its own play button) or the written answer details, including pinyin and English.
- **Scripts & answers** (`TestBooklet`): one page, in test order, like the answer booklet after a TOCFL: every
  recording's script (each line with its own play button, Play all for the whole recording) or text, then each
  question with the answer given, the right one and why; missed questions have red numbers. It opens with the
  Chinese only; **Pinyin** puts pinyin over the characters (as in the Reader) and **English** adds the meanings.
  It rises over the results and the done screen, and the Test tab offers it for the last finished test
  (`lessonTestLast`, kept on the device while its questions are still in the pack).
- **Word lookup** (`TestLookup`): in the Script sheet, Scripts & answers and a Fix round screen after Check, every
  Chinese word works like the app's other sentences: hover or focus shows its meaning, a tap opens it in the
  dictionary. Never during the test or before Check (it would give answers away); choices stay plain buttons.
- **Review deck**: a missed word the learner has studied comes back in the next review (the `lapse`
  option of `markCardReviewed`, owned by `src/utils/srs/reviewProgress.ts`); an unstudied word is only
  logged, never marked learned.
- **Saving**: the run is saved after every answer (`lessonTestAttempt`); closing the window resumes it.
  Results live in `lessonTestSlice` (local to the device for now; not yet cloud-synced).
- **Retakes**: each slot shows the version seen least; earlier lessons the learner missed weigh ×3 in
  review slots; answer letters are spread evenly over A/B/C (`src/utils/lesson/lessonTestPlan.ts`).

## Files

| What | Where |
| --- | --- |
| Authored tests | `content/lesson-tests/book-N/lessonNN.json` |
| Types | `src/types/lessonTest.ts` |
| Taught-word rule | `src/utils/lesson/lessonScope.ts` |
| Planner and scoring | `src/utils/lesson/lessonTestPlan.ts` |
| Screen | `src/screens/lesson-test/` (opened from the lesson window's Test tab) |
| Pictures | `src/assets/images/lesson-tests/<name>.webp`; briefs and tools in `scripts/assets/lesson-test-art/` |
| Audio | `scripts/audio/generateLessonTestAudio.py` → `checkStudioBatch.py` → `publishLessonTestAudio.ts`; receipt `content/audio/lesson_test_audio.json` |
| Pack | `npm run lesson-tests:export` → `public/data/lesson-tests/` (never hand-edit) |
| Checks | `tests/content/lessonTests.test.ts`, `tests/unit/lessonTestPlan.test.ts` |

## Shape of a lesson

`{ schemaVersion: 1, key: "b1l04", bookId, lessonId, band: "A" | "B", allowWords?, slots: [...] }`.
A **slot** is one position in the test: `{ id, part: "listening" | "reading", review?, versions: [...] }`.
Each slot holds **2–3 interchangeable versions** (same kind, same number of questions), so a retake
shows different questions. A `review` slot's versions practise earlier lessons.

Every question has: `id`, `key` (index of the right choice), `why` (one plain-English line, shown in the
Fix round), `focus: { zh, en }` (the "to fix" row), `lesson` (the lesson it practises), `wordIds`
(vocabulary card ids it tests; missed ones go back to review) and optional `grammarIds`. Chinese text is
always `{ traditional, simplified, pinyin, english }` with tone-mark pinyin.

### Books 1–2: TOCFL Novice / Band A (3 choices; 4 where Band A prints them)

| Slot kind | TOCFL part | What the learner does | Notes |
| --- | --- | --- | --- |
| `hear-pick-picture` | Novice 聽力 1 · Band A 問答理解 | hears a sentence, picks one of 3 pictures | `lines` (usually one); a picture trio |
| `picture-hear` | Novice 聽力 2 · Band A 看圖回答 | sees one picture, hears 3 sentences | answers are spoken (`speaker: "N"`), shown as sound bars; Book 2 adds the narrator's question (`prompt`, speaker N) |
| `dialogue` | Novice 聽力 3 · Band A 對話理解 | short dialogue, ding, question, spoken answers | `lines` (F/M), `answerLine`; `printed: true` prints 4 answers the narrator reads and plays once (`plays: 1`; Band A 對話, Band B) |
| `read-pick-picture` | 單句理解 | reads a sentence, picks a picture | the sentence is the question's `prompt` |
| `realia` | 看圖釋義 | a menu, receipt or notice; which statement is true | `transcript` = the exact writing in the picture |
| `scene-gap` | 選詞填空 | one scene picture, gap sentences (＿＿) | each question has `answer` (the full sentence); a reply line follows `——` |
| `paragraph-bank` | 完成段落 | paragraph with `{1}`…`{n}`, a word bank with one extra | `bank.length = blanks + 1`; each word used once |
| `reading` | 看圖釋義 · 閱讀理解 | a notice card, message or short passage, one question | `format`: `message` (last line is the signature), `notice`, `table`, `passage`; 3 choices on a notice card, 4 on a text. A notice or table may carry `picture` + `alt`: the test shows it printed as the real object (a poster, a sign, a timetable board, as TOCFL prints its realia), and the booklet and Script still read its text |

Book 1 has about 7 picture questions out of 20; Book 2 is text and audio with no new pictures.

### Book 2: from the top of Band A into Band B

Book 2 is A2 heading into B1 (`docs/reference/TOCFL.md`), so its tests grow up through the book and meet Book 3's shape
at Lesson 16. No new drawings: Book 2's reading art is an older style, so a picture question uses one of the lesson's
two reading pictures (`reading:<id>`). Messages and passages are `reading` cards the app draws; notices and tables
are `reading` items printed as posters (`picture`, see Pictures).
Questions are pitched at the real exam: about a third need reasoning (a plan that changes, what someone means, what
happens next), and every wrong answer is something the recording or text really says that is wrong here.

**Lessons 1–8 (`band: "A"`, the top of Band A)**: 15 slots, 20 questions per run.

| # | Slot | Kind | Questions | Versions | Notes |
| --- | --- | --- | --- | --- | --- |
| 1 | picture question | `picture-hear` | 1 | 2, sharing one picture | Reading 1's picture; the narrator asks a question about it (`prompt`, speaker N), then reads 3 answers; plays twice (Band A 看圖回答) |
| 2–4 | three short dialogues | `dialogue` | 1 each | 2–3 | 2–4 lines, 3 spoken answers, plays twice (Band A 問答理解, 對話理解) |
| 5–6 | two longer dialogues | `dialogue`, `printed: true`, `plays: 1` | 1 each | 2–3 | 4–6 lines (60–100 characters), 4 printed choices the narrator reads (Band A 對話) |
| 7 | review dialogue | `dialogue`, `review: true` | 1 | 2–3 | like slots 2–4 |
| 8 | review dialogue | `dialogue`, `printed: true`, `plays: 1`, `review: true` | 1 | 2–3 | like slots 5–6 |
| 9–10 | two notice cards | `reading` (`notice`, `table` or `message`) | 1 each | 2 | 3 choices (Band A 看圖釋義: a timetable, an ad, a rental notice, a message) |
| 11 | scene gaps | `scene-gap` | 3 | 2, sharing one picture | Reading 2's picture; 3 choices per gap (Band A 選詞填空) |
| 12 | paragraph | `paragraph-bank` | 4 | 2 | about 110 characters, 4 blanks and a 5-word bank (Band A 完成段落) |
| 13–14 | two short texts | `reading` (`message`, `notice` or `passage`) | 1 each | 2 | 80–130 characters, 4 choices (Band A 閱讀理解) |
| 15 | review text | `reading`, `review: true` | 1 | 2 | like slots 13–14 |

Review share: slots 7, 8 and 15 (3 of 20, 15%), plus review blanks or questions elsewhere to stay inside 15–45%.
Lesson 1 reviews Book 1 Lessons 9–16 (`"book": 1`).

**Lessons 9–16 (`band: "B"`, into Band B)**: 10 slots, 20 questions per run. Everything plays once with 4 printed
choices read aloud, except the opening picture question, the last Band A question.

| # | Slot | Kind | Questions | Versions | Notes |
| --- | --- | --- | --- | --- | --- |
| 1 | picture question | `picture-hear` | 1 | 2 | one of the lesson's reading pictures; spoken question, 3 spoken answers, plays twice |
| 2–3 | two dialogues | `dialogue` | 1 each | 2–3 | 40–100 characters |
| 4 | review dialogue | `dialogue`, `review: true` | 1 | 2–3 | 40–100 characters |
| 5 | dialogue, two questions | `dialogue` with `intro` | 2 | 2 | 100–150 characters; each question's `answerLine` |
| 6 | talk, two questions | `dialogue` with `intro`, one voice | 2 | 2 | an announcement, voicemail or self-introduction, 100–150 characters |
| 7 | notice card, two questions | `reading` (`notice`, `table` or `message`) | 2 | 2 | |
| 8 | cloze passage | `cloze` | 5 | 2 | 120–150 characters, 5 numbered blanks with 4 choices each: words and linking words |
| 9 | passage | `reading` (`passage` or `message`) | 2 | 2 | 150–250 characters |
| 10 | review passage | `reading` (`passage`), `review: true` | 3 | 2 | 150–250 characters |

Review share: slots 4 and 10 (4 of 20, 20%). Band B's item-writing rules below apply from Lesson 9 on; the Band A
lessons follow them wherever they print 4 choices.

### Books 3–4: TOCFL Band B (4 choices, no pictures)

`band: "B"`. Every recording plays **once** (`plays: 1`), its 4 choices are **printed and read aloud**
(`printed: true`, each choice `speaker: "N"`), and the narrator asks each question (`prompt` with `speaker: "N"`).
A recording or text with several questions is one item whose versions all ask the same number.

| Slot kind | TOCFL part | What the learner does | Notes |
| --- | --- | --- | --- |
| `dialogue` | 聽力 對話 1–13 | one dialogue (40–100 characters), one question | two voices, turns shared evenly |
| `dialogue`, 2–3 questions | 聽力 對話 14–30 | one dialogue (100–180 characters) | `intro` 請聽一段對話，然後回答兩個問題。; each question's `answerLine` |
| `dialogue`, talk | 聽力 段落 31–50 | one voice: broadcast, announcement, voicemail, short speech (110–200 characters) | `intro` names it: 請聽一段廣播／一段留言／一段介紹……; each question's `answerLine` |
| `cloze` | 閱讀 選詞填空 | a passage of 140–165 characters with 6 numbered blanks, 4 choices each | blanks test words and linking words (尤其、除了、至於、而、就算) |
| `reading` | 閱讀理解 | a notice, message, timetable or passage with 1–4 questions | `format`: `message`, `notice` (lines like 時間：……), `table` (cells split by ｜, first row the heading), `passage` |

Questions move from facts to a speaker's intent or attitude and a text's main idea (這位小姐的意思是什麼？
作者的看法是什麼？). The app draws notices, messages and timetables from their text, so their writing is exact.

**Book 3 Lessons 1–8 (Band B, B1)**: 10 slots, 20 questions per run.

| # | Slot | Kind | Questions | Versions |
| --- | --- | --- | --- | --- |
| 1–3 | three dialogues | `dialogue` | 1 each | 2–3 |
| 4 | review dialogue | `dialogue`, `review: true` | 1 | 2–3 |
| 5 | dialogue, two questions | `dialogue` with `intro` | 2 | 2 |
| 6 | talk, two questions | `dialogue` with `intro`, one voice | 2 | 2 |
| 7 | cloze passage | `cloze` | 6 | 2 |
| 8 | notice, message or timetable | `reading` (`notice`, `message` or `table`) | 2 | 2 |
| 9 | passage, 180–290 characters | `reading` (`passage`) | 2 | 2 |
| 10 | review passage, 180–290 characters | `reading` (`passage`), `review: true` | 2 | 2 |

Review share: slots 4 and 10 (3 of 20, 15%), plus review blanks or questions elsewhere to stay inside 15–45%.
Lesson 9 uses this plan too.

**Book 3 Lessons 10–16 (Band B, TOCFL Level 4)**: 8 slots, 20 questions per run. Level 4 is harder by length
and by groups, as the official Band B papers are: longer recordings and texts, three questions on one
recording, and one long passage.

| # | Slot | Kind | Questions | Versions | Length |
| --- | --- | --- | --- | --- | --- |
| 1–2 | two dialogues | `dialogue` | 1 each | 2–3 | 60–120 characters |
| 3 | review dialogue | `dialogue`, `review: true` | 1 | 2–3 | 60–120 characters |
| 4 | dialogue, three questions | `dialogue` with `intro` (請聽一段對話，然後回答三個問題。) | 3 | 2 | 150–180 characters, 6–10 turns |
| 5 | talk, three questions | `dialogue` with `intro`, one voice | 3 | 2 | 160–200 characters: a broadcast, a talk, a voicemail |
| 6 | cloze passage | `cloze` | 6 | 2 | 150–180 characters |
| 7 | notice, message or timetable | `reading` (`notice`, `message` or `table`) | 2 | 2 | each question combines two lines or rows |
| 8 | long passage | `reading` (`passage`) | 3 | 2 | 280–360 characters |

Review share: slot 3 plus at least two review blanks or questions elsewhere (the cloze is the usual place), so
every run stays inside 15–45%. In each three-question group, one question asks a detail, one a reason or
condition, and one the speaker's or writer's intent, attitude or main idea.

A later book's **Lesson 1 reviews the book before, Lessons 9–16**: its review questions set `"book"` (e.g. 2)
with that book's `lesson`, and the results name them "Book 2 · Lesson 12".

**Item-writing rules for Band B** (SC-TOP's 命題設計概述, `docs/reference/TOCFL.md`), on top of the rules
below: the first sentence sets the scene; choices about the same length and at most 15 characters, third
person, no "both"/"all of the above"; never a negative question; nothing answerable from common sense
without the recording or text; the right answer paraphrases, never copies; no choice contains another; in a
group each question tests a different point, and none hints at another's answer or shares its choices.

### A 20-question Book 1 lesson (Lesson 4 is the model)

15 slots in this order, 20 questions per run:

| # | Slot | Kind | Questions | Versions | Picture |
| --- | --- | --- | --- | --- | --- |
| 1–2 | two hear slots | `hear-pick-picture` | 1 each | 3, sharing one trio (each version hears a different panel) | new trio |
| 3–4 | two picture slots | `picture-hear` | 1 each | 2, sharing one picture | this lesson's reading picture (`reading:<id>`) |
| 5–6 | two dialogues | `dialogue` | 1 each | 2–3 | none |
| 7–8 | two review dialogues | `dialogue`, `review: true` | 1 each | 2–3 | none |
| 9–10 | two read slots | `read-pick-picture` | 1 each | 2–3, sharing one trio | new trio |
| 11–12 | two realia | `realia` | 1 each | 2, sharing one picture | new menu, receipt, notice… |
| 13 | scene gaps | `scene-gap` | 3 | 2, sharing one scene | new scene |
| 14 | paragraph | `paragraph-bank` | 4 | 2 | none |
| 15 | review reading | `reading`, `review: true` | 1 | 2 | none |

Review share: the two review dialogues and the review reading (3 of 20), plus review questions elsewhere if
needed, keep every run at 15–45%. Lesson 1 has no earlier lessons: its review slots test Lesson 1 too.

## Content rules (enforced by `tests/content/lessonTests.test.ts`)

- **Taught words only**: every character must belong to words taught by this lesson (earlier books, this
  book's lessons up to this one, grammar example words, numerals). Book names and the few needed extras go
  in `allowWords`.
- **Obvious words are fine; new words are not** (owner, 2026-11-23). A word made only of taught characters
  whose meaning is plainly the sum of its parts may be used though no word list has it: 晚餐 (晚 + the 餐 of
  餐廳), 河邊, 大雪. A natural word that needs an untaught character, or whose meaning is not the sum (薪水,
  放學, 塞車), stays out of the test: say it with taught words, and add the word to `everyday-words.json` here,
  with the lesson and the sentence it would have gone in. That list is what a native speaker would say; how
  learners get to see it is still to be decided.
- **Every grammar point** of the lesson appears in every possible run; the review share is 15–45%.
- **The lesson's new words** (Band B tests, Book 2 Lesson 9 onward): the first and the second version each
  show at least 70% of the lesson's new word cards, and all versions together at least 90%. A word that will
  not sit naturally stays out; the rule leaves room for those.
- **One right answer, decided by the context.** Wrong answers are real taught words or facts from the
  recording, text or picture that are wrong *here* (the next price on the menu, the drink she turned down).
  Choices are about the same length; no choice repeats; the bank never lists answers in blank order.
- **Heard choices must sound different**: 他 and 她 are both tā, so two spoken choices never differ only
  there. A picture question never rests on telling two look-alike characters apart (use a girl and a boy).
- **TOCFL-like, never copied**: the saved mock exams (© SC-TOP) are a format reference only. The exam's parts
  per band, how the books map to its levels and SC-TOP's item-writing rules are in `docs/reference/TOCFL.md`.
- **Pinyin**: tone marks, word-joined like the book (Wǒmen yào liǎng wǎn niúròu miàn.), with the Taiwan
  readings the word lists use (xīngqí, wǎnshàng, xiānshēng). Spellings the tests share: hái méi, yǒu kòng,
  jiù yào, zhège / nàge / nǎge, nán de / nǚ de, yǒu yìsi, verb + le apart (wèn le), experience 過 as
  neutral guo (qù guo; the verb 過 in 過馬路 keeps guò).
- **Taiwan usage**: taking someone's photo is 幫 + person + 照相 (給 marks a receiver: 寫信、打電話、買);
  大家 is a group the speaker belongs to or speaks to, not three people in a picture; a time after
  midnight is not 昨天晚上三點 (pick times that cannot be misread).
- **Choices don't give themselves away**: the key is not the only choice copied word for word from the
  text, and not the one choice that shares a part with both others.
- **One world**: the book characters keep the same facts in every test. The book's facts come first (its
  dialogues and readings are in each lesson brief); a fact a test adds is listed below and reused, never
  contradicted. Dates with a weekday follow the book's calendar: 九月二十三號 is a Saturday (B1 L2: "today
  is Friday, tomorrow is the weekend"), so 9/30, 10/7 … 11/4 are Saturdays. The tests add 12/2 and 12/30 (Saturdays) and 12/31 (a Sunday;
the MRT runs until 2:00 on 1/1) (B1 L14, L16).

| Character | From the book | Added by the tests |
| --- | --- | --- |
| 王宜文 Yiwen | American (B1 L1 exercises); birthday 九月二十三號, party 晚上六點 at her home (B1 L2); gives Youmei two Chinese books (B1 L3) | loves tea, not milk tea (B1 L1–L2 tests); can swim; plays tennis with Youmei one Saturday morning, swims that afternoon, dinner with her in the evening (B1 L7, L9 messages); tries on a long blue skirt with Yuanzhen at a department store by an MRT station (B1 L8 test); meets Youmei at a movie theater entrance at 3 p.m. one day, after mailing a letter at the post office (B1 L14 message); invites Yuanzhen to a science exhibition one Sunday, a 5-minute walk from an MRT station, meeting at the station entrance at 9:00 (B1 L15 note) |
| 小林友美 Youmei | Japanese; loves fruit and bubble milk tea (B1 L1); 19; on school days up at 6:30, school 7:00, class 8:40, lunch 12:00, library 1:00, home to cook 4:00, dinner 6:00, bed 10:00 (B1 L2); orders black tea (B1 L4) | birthday 10月7日 星期六, party 晚上六點 at her home (B1 L3 invitation; the party picture B1L03-R03 is in the evening); doesn't love water (B1 L1 test); can't swim but wants a beach day with Yiwen (Saturday, 9 a.m. to 7 p.m.); afternoon tea with Yiwen one Sunday at the café next to the school, 2:00 (B1 L7 messages); plays tennis well (B1 L9 message); a trip with Yuanzhen to 天美飯店, which has a post office next door (B1 L7 test); lives in a dorm (book: B1L09-R01, B1L11-R01), does homework there and goes to the library at 7 p.m. (B1 L13 note); studies at the library until 9 the evening before an exam (B1 L14 message); invites Yiwen to the lantern show on the Saturday evening of B1L15-R02 (B1 L16 note) |
| 李中明 Zhongming | Indonesian (B1 L1); on Monday no morning class, library at 9:00, class in the afternoon until 4:40 (B1 L2); buys Youmei flowers and a cake, and two white pencils with Yiwen (B1 L3); loves beef noodles, likes coffee and tea (B1 L4) | birthday 11月4日 星期六 (B1 L2 invitation); classes Mon 1:00–4:40, Tue 9–12, Thu 10–12, Fri 8–12 (B1 L2 timetable; B1 L4 has his 1:00 class); loves water, not milk tea (B1 L1 test); one Wednesday (no class) goes with Guo'an by MRT to watch planes at the airport, meeting at the station at 9:00 (B1 L9 note); Guo'an plans a Sunday bike ride with him if it isn't cold, otherwise afternoon tea at a café (B1 L13 note); Guo'an's bakery needs someone on weekends, two hours a day, and Zhongming goes with Guo'an to meet the boss after class (B1 L15 note, following B1L12-R02), so he works weekends as in B1L15-R02 and comes to the lantern show after work (B1 L16 note) |
| 高家樂 Jiale | British; surname 高 (B1 L1 exercises) | loves tea, not milk tea (B1 L1 test card); does homework on the library's 2nd floor (the 3rd is too crowded) and asks Zhongming to join him after class (B1 L12 note) |
| 中明的家人 his family | mother cooks, has a living room with a sofa; older brother (B1 L5) | mother: home at 8 p.m. on a busy day, leaves dinner (beef noodles) in the kitchen (B1 L5, L10 notes); brother: own room with a table, studies at the library, home at 6 (B1 L5–L6 notes) |
| 元真, 國安, 老師 | see the book from B1 L7 on | 元真 writes to a sick Guo'an and brings apples 明天, as in B1L10-R01 (B1 L10 note); the calligraphy teacher (teacher.webp, a woman) teaches 2:00–4:00 (B1 L9 test); 元真 buys only a pair of socks at a department store (the skirts are too expensive) and suggests the bookstore with 宜文 that weekend (B1 L12 note) |
| The B1 L5 room reading | B1L05-R03 is a girl's room (the art shows a girl and a cat) | never make its narrator Zhongming |

Book 2's cast keeps its own facts the same way (the book's readings first; `npx tsx scripts/content/lessonTestBrief.ts`
lists each lesson's):

| Character | From the book | Added by the tests |
| --- | --- | --- |
| 山本良介 Ryosuke | Japanese, lives in the school dorm, was shy before Taiwan; met a girl online, invited her and her friends to the school dance (B2 L1) | writes 美心 a message after the dance: the girl came with her friends, they walked on campus afterwards, he asks where to take her next; the girl dances well and loves to joke (B2 L1 test) |
| 美心 | studies in the Italian department; shares a dorm room with 可欣 (B2 L9) | going to the library one Tuesday afternoon, where 可欣's note asks her to return two books and borrow a Japanese history book (B2 L9 test) |
| 可欣 | takes a Japanese history course with quizzes, an oral exam and a composition (B2 L9) | has class until 8 p.m. that Tuesday (B2 L9 test) |
| 以凡 | starts at the Chinese Language Center next month in B2 L16 | never an unnamed exchange student at the center before L16 |

Two teachers surnamed 王 already appear (a man in B1 L1, a Taiwanese woman in B1 L2): avoid 王老師 in new tests. Where the book disagrees with itself (Yiwen swims 不太好 in B1L06-R01 but 不錯 in R03; Guo'an's 4:00 class vs his 4–6 bakery job; 元真's apples 明天 vs 今天), never test that fact.

How the book characters look in the B1 L11–16 reading art (keep new picture briefs consistent):
Zhongming curly black hair, yellow top; Jiale curly hair, round glasses, orange sweater; Guo'an short black
hair, green hoodie under a navy jacket; Yiwen high black ponytail, teal jacket; Youmei short reddish-brown
bob with bangs, red cardigan; the teacher a blue cardigan.

Quality gate before a lesson ships: two blind solvers agree on every key and find no second defensible
answer; a solver given only the choices (no recording or text) does no better than chance; the
`mandarin-content-qa` agent reviews it; then the owner's review.

## Pictures

Book 1 draws its picture questions and realia; Books 2 and 3 draw only their notices and tables as posters
(`reading` items with `picture`, named after the item id). The same pipeline and review apply.

Drawn by Codex image generation from a written brief, never in code. Style: the owner's lesson covers
(`scripts/assets/lesson-test-art/style.txt` is their master prompt from `docs/reference/READING_ART_PROMPTS.md`;
the approved cover `src/assets/images/readings/b1l01-r01-new-classmate-v8.webp` is every picture's style
reference): flat, saturated, geometric, never anime and never a lone clip-art icon on a blank background. The
book characters keep their looks (portraits in `src/assets/images/characters/portraits/`). Every drawing is
reviewed with `scripts/assets/lesson-test-art/REVIEW.md` (weird AI mistakes, focus, content, text, style)
before it is cut; a failed one is redrawn with the reviewer's one fix.

- **Picture trios** (answer pictures): one 3-panel strip, the same scene three times with **one detail
  changed** (TOCFL's rule), white gutters between panels, no numbers or labels.
- **Single pictures** (scenes, realia): one image. Menus, receipts and notices state the **exact**
  Traditional Chinese text in the brief; check every character by eye before use.
- Vary scenes across lessons; reuse existing art only where it truly fits. The two `picture-hear` slots use
  the lesson's own reading pictures, named `reading:<reading id>` (see `src/data/readingIllustrations.ts`).
- **Until Codex draws a picture**, `placeholders.py` writes a plain card with its description (or, for
  realia, its exact writing) and lists it in `scripts/assets/lesson-test-art/pending.json`; `cut.py`
  replaces the card with the art and takes it off the list. Briefs live in
  `scripts/assets/lesson-test-art/briefs/<name>.txt`; a brief opens with `Kind:` (strip or single),
  `Style:` (objects or scene; both now draw from the cover, kept for older briefs) and `Characters:` (the
  portraits to attach), lines `generate.sh` leaves out of the prompt. `draw_batch.py` draws several at once
  with the right references.

```bash
python3 scripts/assets/lesson-test-art/draw_batch.py 3 b1l04-drinks b1l04-menu
```

```bash
python3 scripts/assets/lesson-test-art/cut.py b1l04-drinks:strip b1l04-menu:single
```

## Authoring a lesson

1. Brief: `npx tsx scripts/content/lessonTestBrief.ts b1l05` writes `output/lesson-test-briefs/b1l05.md`
   (the lesson's words, grammar points, dialogues, reading pictures and what earlier lessons taught).
2. Draft the lesson to the slot plan above, then check it until it is clean:
   `npx tsx scripts/content/checkLessonTest.ts <draft.json> --no-pictures` (same rules as the content tests).
   The checker only sees characters, so also read the review list from
   `npx tsx scripts/content/lessonTestScopeScan.ts <draft.json>`: words built from taught pieces that are not
   taught themselves (各位, 過生日) and grammar the book teaches later (早就, V下來). Reword any that is more than
   the sum of its pieces.
3. Blind review: `npx tsx scripts/content/lessonTestSheet.ts <draft.json> --mode learner --out sheet.md`
   (and `--mode choices`) gives reviewers the test without its keys. Two solvers answer it blind, one only
   from the choices, and a language reviewer reads the full draft; every disagreement is fixed or justified.
4. Place it as `content/lesson-tests/book-N/lessonNN.json`, add its picture briefs, run `placeholders.py`
   on it, voice it (Audio below), export the pack, and run the content tests.

## Audio

Yating TTS voices with a Taiwan accent (`--engine yating`, key `YATING_API_KEY` in `.env`): **F** 雅婷,
**M** 家豪, **N** 意晴 the narrator (questions and spoken answers). The A/B/C/D letters are English letter
clips. Dialogue voices speak like everyday conversation; the narrator like a test recording. Each book has
its own pace per voice (`YATING_PACE`: near natural speed, evened out between the voices; Book 1 adds a
short pause at commas). The ding is a recorded small bell (`scripts/audio/sounds/lesson-test-ding.mp3`, CC0).
The script's default engine is the older local Qwen studio voices (Vivian, Dylan, Serena).

1. Generate: `<venv>/bin/python scripts/audio/generateLessonTestAudio.py --engine yating --lessons b2l01 b2l09`
   (`<venv>` = `output/qwen-pilot-venv` in the main checkout; keys space-separated). The batch holds only the
   lessons named, which is enough: publishing adds them to the receipt and keeps every other test's clips, and
   the A–D letters are the published ones, and a line another test already published in the same voice and pace
   keeps that recording (so it is never re-voiced or paid for twice). Within one batch, name every lesson it has
   voiced so far (its manifest is rewritten from the list).
2. Check: `checkStudioBatch.py output/lesson-test-audio` (independent ASR must hear the whole line; endings
   must fade; lines the owner listened to and accepted are listed in the batch's `asr-reviewed.json`).
   Rejected takes are re-voiced by running step 1 again, at a speed nudged by at most 0.05.
3. Publish: `node --env-file=<.env> --import tsx scripts/audio/publishLessonTestAudio.ts --upload`
   (uploads to R2 under `lesson-test-studio/v1/`, merges the batch's clips and voices into the receipt).
4. Export: `npm run lesson-tests:export -- --strict` (fails if a spoken line has no recording), then commit
   the content, receipt and pack together.

## The mock test's pool

Every question here is also a question of the TOCFL mock test (Library → TOCFL progress → Mock test). Nothing is
exported for it: the app builds the pool from these packs when the mock test opens
(`src/utils/mockTest/poolLabels.ts`).

- **Labels come from the lesson**: band and level from where the lesson sits in the books, the section from the
  item's shape (`A:listening:picture-hear`, `B:reading:cloze`, …), the first difficulty from how far into its band the
  lesson is, on the scale the official score tables follow (`docs/reference/TOCFL.md`, "How the tests are scored").
- **A slot's versions never meet**: one mock test shows at most one version of a slot.
- **Adding questions** needs no code: a new lesson test joins the pool by itself. A band's fixed paper opens once the
  pool holds a full paper for it (`bandOpen`), and a paper's make-up is the table in `src/utils/mockTest/recipes.ts`.
- **See the whole pool**: `npm run mock-test:pool` writes a page (`output/mock-test-pool/`) with the totals, what each band's
  full paper needs against what the pool has, the questions per level and every question behind filters.
