# 時代華語 (Modern Chinese) Official Audio Sources

Research notes (verified 2026-08-28) on where the official audio for the book
series behind RongWaps lives online, per-lesson dialogue tracks, and what
granularity is available. Full machine-readable index: `docs/audio_index_book1.json`.

## The book

- Series: **時代華語 / Modern Chinese** (淡江大學華語中心編著), published by 正中書局.
- Each printed book's **copyright page has a QR code** that links to the cloud
  audio for that book ("可下載雲端MP3音檔", "音檔隨掃隨聽") — the official
  full-book audio is included with the physical book.
- Official audio track naming: `B1-LL-P-T.mp3` — **LL** = lesson, **P** = part,
  **T** = track. This maps 1:1 onto the app's `audioReference` strings
  (`01-1-3` → `B1-01-1-3.mp3`).

## Official online sources (verified links)

### 1. 淡江大學華語中心 — 數位教材試用平臺 (official digital material platform)

- Platform: <https://sites.google.com/clc.tku.edu.tw/modernchinese2022trial>
- English mirror: <https://sites.google.com/clc.tku.edu.tw/modern-chinese>
- Intro on the CLC site:
  <https://www.clc.tku.edu.tw/about/about_publishing/content/01AFB5B398FB79330E4778762AFBF028>
- Contains the official 教材下載 page with per-lesson digital materials
  (slides, worksheets, comics, storybooks, Kahoot, VR360) and the official
  Drive folders below.

### 2. Official Google Drive folders (linked from the platform above)

| Folder | Drive ID | Contents |
|---|---|---|
| 時代華語電子書試閱版 (ebook trial) | `13AaR3zL8Jll2duFxZlo_oQKwANRkqKau` | E-book samples: B1-L1, B1-L2, series intro |
| Book 1 (第一冊 正式版) | `13dDs0muO0B0TCdS_qBiFkv-tx9esbjGW` | Textbook 1 + Workbook 1 |
| Textbook 1 → 2.對話-生詞-語法-短文 | `1gciBRMnoRbNKEmhPCRSjaiOl0DEbcgN7` | **Lesson 1–16 audio**, 8 MP3s per lesson (128 total) |
| Workbook 1 → Listening Tests | `1KJHqwiVHkp2tAF7_IejBSO6kAu2xJIG5` | **Lesson 1–16 listening-test audio** (58 MP3s, `B1-LL-A/B/C/D`) |

Folder URLs use the form
`https://drive.google.com/drive/folders/<ID>`.

### 3. Direct streaming URLs (work without login, verified)

- `https://drive.usercontent.google.com/download?id=<FILE_ID>&export=download`
  → `audio/mpeg`, supports Range requests, sets
  `Content-Disposition: attachment; filename="B1-…mp3"`.
- Book 1 track IDs are in `content/audio/audio_index_book1.json`; Book 3
  vocabulary and dialogue track IDs are in `content/audio/audio_index_book3.json`.

### 4. Book 3 vocabulary audio

- Official source page: <https://sites.google.com/clc.tku.edu.tw/modernchinese-official/音檔>.
- The linked Book 3 Drive folder contains 32 vocabulary tracks named
  `B3-LL-P-2.mp3` (Lessons 1–16, Parts 1–2). The index stores their Drive IDs.
- Local originals (vocabulary + dialogue) live in ignored `output/official-audio/book3/` and are
  the alignment source. `node scripts/audio/reencodeBook3Audio.mjs` re-encodes them to mono 96 kbps
  (`output/official-audio/book3-r2/`, hashes in `content/audio/audio_manifest_book3.json`), and
  `uploadOfficialAudio.mjs --book 3` puts them in the R2 bucket like Book 1. The app plays
  timestamp ranges from `B3-LL-P-T.mp3` via `VITE_AUDIO_BASE_URL`; nothing streams from Drive.

### 5. Other official/licensed channels

- **Printed books (Books 1–4)**: QR code on the copyright page → full-book
  cloud MP3s. This is the official channel for Books 2–4 audio, which is not
  otherwise public online.
- **HyRead ebook 有聲書** (audio-book editions, library-licensed), e.g.
  時代華語 1 作業本 有聲書: <https://hkdemo.hyread.hk/bookDetail.jsp?id=217014>
- Booksellers confirm the cloud-MP3 model, e.g.
  [文鶴 (時代華語4)](https://www.crane.com.tw/crane/index.php?action=product_detail&prod_no=P0116400196651),
  [師大書苑 (時代華語2)](https://www.shtabook.com/product.php?pid=310).

## Track structure per lesson (verified with Lesson 1, durations in seconds)

| Track | Length | Likely content |
|---|---|---|
| `B1-LL-1-1` | 47s | 對話一 Dialogue 1 (full) |
| `B1-LL-1-2` | 133s | 生詞 vocabulary |
| `B1-LL-1-3` | 113s | 語法/句型 grammar examples |
| `B1-LL-2-1` | 32s | 對話二 Dialogue 2 (full) |
| `B1-LL-2-2` | 68s | 生詞 vocabulary |
| `B1-LL-2-3` | 83s | 語法/句型 grammar examples |
| `B1-LL-3-1` | 33s | 短文 reading |
| `B1-LL-3-2` | 115s | 短文/生詞 related |

These match the app's `audioReference` usage: dialogue 1 = `LL-1-1`,
dialogue 2 = `LL-2-1`, grammar pages = `LL-P-3`.

## In-app hosting pipeline (implemented)

- Files are re-encoded to **96 kbps mono MP3** (~70% smaller than the ~320
  kbps stereo originals) and hosted in the existing public `vocabulary-audio`
  Supabase bucket under their official names (`B1-01-1-1.mp3`), so the client
  durable-cache → public URL → `/api/audio` proxy chain serves them with zero
  server changes.
- **對話一 tracks (`B1-LL-1-1.mp3`) are intro-trimmed at the true dialogue
  start.** Every dialogue-1 track opens with ~11s of music followed by a
  SPOKEN lesson title (e.g. 「第一課 新同學 對話一」, ~13–19s) before the
  dialogue. `scripts/audio/align_dialogue_audio.py` finds where line 1 actually
  starts (Whisper + pinyin matching) and re-cuts the file there (keeping
  ~0.8s of pause). Trim points are in `docs/audio_manifest_book1.json`
  (`trimmedIntroSec`) and in the alignment data (`trimSec`).
- **Karaoke alignment (MMS forced alignment)**: `scripts/audio/align_mms.py` force-aligns
  every reading's authored lines to the trimmed audio at CHARACTER resolution using
  `torchaudio.pipelines.MMS_FA` (wav2vec2 CTC over tone-free pinyin). Output:
  `content/dialogueAlignment.json` — per-line start/end + per-character onsets
  (`chars[]`, each ending at the next onset for seamless karaoke) + per-character and
  per-line confidence scores. Un-trimmed 短文 tracks (which open with a spoken
  `短文` + reading-title intro) have line 1 located via Whisper, then are aligned from
  that onset. Lines whose mean score is < 0.5 (the recording diverges, e.g.
  兩百一十五 read as 二百一十五) are marked `unmatched` and fall back to TTS. The old
  Whisper-token-timestamp alignment in `scripts/audio/align_dialogue_audio.py` is superseded
  for alignment (kept only for its download / intro-trim / manifest steps).
- **Reader karaoke UI**: playback bar (play/pause + live progress), current
  line highlight, per-word highlight, and tap-a-line to hear just that line
  (`audioService.playRange`). Missing or failed alignments degrade to
  whole-track playback / TTS.
- Scripts:
  - `scripts/audio/downloadOfficialAudio.mjs` — download from Drive + ffmpeg
    re-encode (no trim; alignment owns trimming).
  - `scripts/audio/align_mms.py` — MMS forced alignment → `content/dialogueAlignment.json`
    (venv: `output/venv`; Whisper model cache: `output/whisper-models`).
  - `scripts/audio/align_dialogue_audio.py` — legacy: Whisper alignment + intro re-trim +
    manifest update (alignment superseded; kept for the download/trim steps).
  - `scripts/audio/uploadOfficialAudio.mjs` — upload `output/official-audio/book1/`
    to `vocabulary-audio` (needs `SUPABASE_SERVICE_ROLE_KEY` in env).
- The audio Cache API is versioned (`rongwaps-audio-v3` in
  `src/services/audioService.ts`): bump it whenever hosted audio changes so
  browsers re-fetch instead of playing stale files.

## Sentence-level audio: does not exist officially

The official set is **track-level only** (one full take per dialogue /
vocabulary / grammar block) — there are no per-sentence files. The app can play
timestamped ranges from Book 1 and Book 3 vocabulary tracks; these ranges are
aligned to the textbook's example sentences and do not create or host new audio
files. Grammar and dialogue tracks are separate. Options for other sentences:

1. **Cut the official dialogue tracks** (`LL-1-1`, `LL-2-1`) per sentence using
   silence detection (takes are clean single-take recordings; dialogues run
   30–50s). Requires hosting the derived clips ourselves.
2. Keep the app's existing **TTS pipeline** for per-sentence audio and use
   official tracks only for whole-dialogue playback.
3. Ask 淡江大學華語中心 for per-sentence audio if one exists internally.

## Vocabulary-example range pipeline

- `scripts/audio/downloadBook3VocabularyTracks.mjs` verifies and stores the 32
  Book 3 vocabulary tracks under ignored `output/` for alignment only.
- `scripts/audio/alignVocabularyExampleAudio.py` verifies local tracks against
  their source manifests, matches Book 1 tracks using existing vocabulary-word
  recordings, then uses MMS forced alignment and printed Pinyin to create ranges.
  It writes a report and draft under ignored `output/audio/vocabulary-example-audio/`.
- Review `alignment-report.json`; `--apply` writes a complete result for every
  source example when verified range coverage is at least 90%. Entries that do
  not clear the alignment checks omit a recorded range and use the app's existing
  speech fallback, rather than publishing a guessed timestamp.
- An entry with `alignment.source` borrows its range from a dialogue (`dialogue`) or from another
  word of the lesson (`card`). `--apply` keeps it as it is: this word's place on the vocabulary
  track does not say that sentence.
- Then run `npm run vocab:examples`, `npm run course-examples:export`, and
  `npm run flashcard-extras:export` to regenerate the served packs and manifests.
- Alignment requires the vocabulary-word originals in
  `output/audio/vocabulary-trim-v1/originals/`, the Book 1 track files in
  `output/official-audio/book1/`, Book 3 tracks from the download step, FFmpeg,
  and the existing `output/align-venv` MMS environment.

## Licensing caveats

- The official Drive folders are published by the 淡江 CLC for **trial /
  classroom use** (the platform asks schools to sign a 合作授權書 for
  redistribution). Hotlinking individual MP3s from the shared folder is fine
  for personal use; a public app that mirrors or re-hosts the files should
  confirm with 淡江大學華語中心 / 正中書局 first.
- Do not republish the audio; prefer streaming from the official URLs or
  serving only to learners who own the book.

---

# Appendix: Lessons 15 & 16 curriculum and transcripts

# Modern Chinese (時代華語) Book 1 — Lessons 15 & 16 Curriculum & Online Sources

This document compiles the verified online sources, canonical lesson titles, full dialogue and reading transcripts, vocabulary lists, grammar points, and official audio file mappings for **Lessons 15 and 16** of 《時代華語》第一冊 (*Modern Chinese Book 1*), edited by 淡江大學華語中心 (TKU CLC) and published by 正中書局 (Cheng Chung Bookstore).

---

## 1. Verified Online Sources & References

### Official Platforms & Publishers
- **正中書局 (Cheng Chung Bookstore — Publisher)**:
  - Official Website: <https://www.ccbc.com.tw>
  - Book 1 Catalog: Confirms 16 total lessons in Book 1 (Lesson 15: 十二生肖, Lesson 16: 在台灣旅行).
- **文鶴書店 (Crane Publishing — Distributor)**:
  - Catalog Page: <https://www.crane.com.tw>
- **淡江大學華語中心 (TKU CLC — Editorial Board)**:
  - Official Digital Trial Platform: <https://sites.google.com/clc.tku.edu.tw/modernchinese2022trial>
  - English Platform Mirror: <https://sites.google.com/clc.tku.edu.tw/modern-chinese>
  - Official Book Information: <https://www.clc.tku.edu.tw/about/about_publishing/content/01AFB5B398FB79330E4778762AFBF028>

### Official Cloud Audio Storage (Google Drive)
- **Book 1 Audio Root Folder**: `13dDs0muO0B0TCdS_qBiFkv-tx9esbjGW`
- **Textbook 1 Track Folder (對話-生詞-語法-短文)**: `1gciBRMnoRbNKEmhPCRSjaiOl0DEbcgN7`
- **Lesson 15 Audio Folder**: `1L175gjHFcn7UmRthVUo_GfnO3x3AvFad`
- **Lesson 16 Audio Folder**: `180NoISHcrFpfzm_UgCRBPRDCdsxanwgq`
- **Workbook 1 Listening Tests Folder**: `1KJHqwiVHkp2tAF7_IejBSO6kAu2xJIG5`

### Verified Teaching Resources & Scans
- **華語老師Alva的華語課 (Alva Chang)**:
  - **Lesson 15 (十二生肖)**:
    - Text, Pinyin & English Translation: <https://alva20201010.wordpress.com/2023/10/15/時代華語一第十五課-課文拼音＋英語翻譯/>
    - Speaking Practice & Grammar: <https://alva20201010.wordpress.com/2023/10/30/時代華語一第十五課-口說練習/>
  - **Lesson 16 (在台灣旅行)**:
    - Text, Pinyin & English Translation: <https://alva20201010.wordpress.com/2023/11/12/時代華語一第十六課-課文拼音＋英語翻譯/>
    - Speaking Practice & Grammar: <https://alva20201010.wordpress.com/2023/11/25/時代華語一第十六課-口說練習/>

---

## 2. Lesson 15: 「十二生肖」 (The Chinese Animal Zodiac)

- **Label**: `Lesson 15`
- **Canonical Title**: `The Chinese Animal Zodiac · 十二生肖`
- **Local Audio Path**: `output/official-audio/book1/B1-15-*.mp3`

### Audio Track Directory (Lesson 15)

| File Name | Drive File ID | Type | Content |
|---|---|---|---|
| `B1-15-1-1.mp3` | `1FwKO8MQ3EHAfVn37EWAoMAjBz4N2THbF` | Dialogue 1 (Normal Speed) | 家樂, 友美, 元真 |
| `B1-15-1-2.mp3` | `10aHRgs4UOlxi2UahPXAlzqvpADmXiv6B` | Dialogue 1 (Slow / Teaching) | 家樂, 友美, 元真 |
| `B1-15-1-3.mp3` | `1dGOykKxaNScsdzB47sEyeJw6YJTXrnGd` | Vocabulary 1 | 生詞 (Part 1) |
| `B1-15-2-1.mp3` | `1xEeGvys7xglyXOy6qQAZIbH3l1Hfnroq` | Dialogue 2 (Normal Speed) | 宜文, 中明 |
| `B1-15-2-2.mp3` | `1SQYpnVV4XOqkTeU8nX-fJcd5evwKeuG-` | Dialogue 2 (Slow / Teaching) | 宜文, 中明 |
| `B1-15-2-3.mp3` | `1avJh7lGs0zMZGOB1IxlJDvd7hiLYMx_p` | Vocabulary 2 | 生詞 (Part 2) |
| `B1-15-3-1.mp3` | `1fnOWWIuSTOgf37uwSTy9bVn5FSfMhs5c` | Short Reading (短文) | 有趣的十二生肖 |
| `B1-15-3-2.mp3` | `1ttekW6xwJnFbpjnkre-1x4AsYdNoXk9T` | Vocabulary 3 | 生詞 (Part 3) |

---

### Lesson 15 — Dialogue 1 (對話一)
- **Audio**: `B1-15-1-1.mp3`
- **Characters**: 家樂 (Jialé), 友美 (Yǒuměi), 元真 (Yuánzhēn)

```text
家樂: 我們下個星期要學第十五課，我剛才先看了一點，書上有很多種動物，我覺得很有意思。
友美: 有哪些動物？
家樂: 我記得有羊、馬、兔子，最特別的是龍。你看看！
友美: 原來是十二生肖，真的很有意思。
家樂: 什麼是十二生肖？
友美: 華人用不一樣的動物代表每一年，一共有十二種動物。
元真: 越南也有十二生肖，可是我們沒有兔年，有貓年。我是貓年出生的，屬貓。
家樂: 真的？好有趣！原來越南的生肖跟中國的有點不一樣。我好想知道我屬什麼。
友美: 很簡單，上網一查就知道了。
家樂: 好，我上網查查看。
```

**English Translation**:
- Jialé: We are going to study Lesson 15 next week. I just glanced at it earlier. There are many kinds of animals in the book, which I think is very interesting.
- Yǒuměi: What animals are there?
- Jialé: I remember there are goats, horses, rabbits, and the most special one is the dragon. Take a look!
- Yǒuměi: Oh, so it’s the Chinese zodiac! That’s really fascinating.
- Jialé: What is the Chinese zodiac?
- Yǒuměi: Chinese people use different animals to represent each year. There are twelve animals in total.
- Yuánzhēn: Vietnam also has the twelve zodiac animals, but we don't have the Year of the Rabbit; we have the Year of the Cat. I was born in the Year of the Cat, so my zodiac sign is the cat.
- Jialé: Really? How interesting! It turns out Vietnam's zodiac is a bit different from China's. I really want to know what sign I am.
- Yǒuměi: It's very simple. Just look it up online and you'll know immediately.
- Jialé: Okay, I'll search for it online.

---

### Lesson 15 — Dialogue 2 (對話二)
- **Audio**: `B1-15-2-1.mp3`
- **Characters**: 宜文 (Yíwén), 中明 (Zhōngmíng)

```text
宜文: 中明，你手裡拿著什麼？
中明: 這是燈籠。
宜文: 燈籠上的小老虎好可愛。
中明: 這是我朋友做的，因為他屬虎。你知道十二生肖嗎？
宜文: 知道，友美跟我講過。
中明: 這個星期六是元宵節，你跟友美會去看燈會嗎？
宜文: 友美說她想去，我還沒決定去不去。燈會好玩嗎？
中明: 我去年去看了，很多大人帶著小孩去看燈會，非常熱鬧。我照了很多相片。
宜文: 那我這個週末一定要去看看。
中明: 我週末還要工作，打算一下班就去看燈會。我們可以約友美一起去。
```

**English Translation**:
- Yíwén: Zhongming, what are you holding in your hand?
- Zhōngmíng: This is a lantern.
- Yíwén: The little tiger on the lantern is so cute.
- Zhōngmíng: A friend of mine made it because he was born in the year of the tiger. Do you know about the twelve zodiac animals?
- Yíwén: Yes, Youmei mentioned it to me.
- Zhōngmíng: This Saturday is the Lantern Festival. Are you and Youmei going to see the lantern show?
- Yíwén: Youmei said she wants to go, but I haven't decided yet. Is the lantern festival fun?
- Zhōngmíng: I went last year. Many adults brought their kids to see the lantern show; it was very lively. I took a lot of pictures.
- Yíwén: Then I must definitely go see it this weekend.
- Zhōngmíng: I have to work this weekend, but I plan to go see the lantern show right after getting off work. We can invite Youmei to join us.

---

### Lesson 15 — Reading (短文): 有趣的十二生肖
- **Audio**: `B1-15-3-1.mp3`

```text
今天一進教室，就看到桌上放著幾隻用紙做的動物，黑板上也有很多張動物的圖片，我覺得很有趣。
老師告訴我們，很久以前，有十二種動物一起參加了一個過河比賽，看誰游得最快。
開始比賽以後，每隻動物都游得很快很辛苦。老鼠先過了河，第二個到的是牛，最後到的是豬。老鼠贏了，排第一，其他動物排後面。
這次比賽以後，華人就用鼠、牛、虎、兔、龍、蛇、馬、羊、猴、雞、狗和豬代表每一年，而且叫這十二種動物「十二生肖」。
華人聊天的時候，會問別人「你屬什麼？」。每年到了元宵節，代表那年的動物燈籠，也會最受歡迎。
```

**English Translation**:
As soon as I walked into the classroom today, I saw several paper animals placed on the table, and there were also many pictures of animals on the blackboard. I found it very interesting.
The teacher told us that a long time ago, twelve animals entered a river-crossing race together to see who could swim the fastest.
After the race began, each animal swam hard and fast. The rat crossed the river first, the ox arrived second, and the pig arrived last. The rat won, ranking first, and the other animals lined up behind.
After this race, Chinese people used the rat, ox, tiger, rabbit, dragon, snake, horse, goat, monkey, rooster, dog, and pig to represent each year, calling these twelve animals the "Twelve Zodiac Animals".
When chatting, Chinese people often ask others, "What is your zodiac sign?". Every year during the Lantern Festival, the lantern representing the animal of that year is also the most popular.

---

### Lesson 15 — Vocabulary (生詞)
- **Part 1**: 羊 (yáng, sheep/goat), 馬 (mǎ, horse), 兔子 (tùzi, rabbit), 龍 (lóng, dragon), 代表 (dàibiǎo, represent), 越南 (Yuènán, Vietnam), 出生 (chūshēng, to be born), 屬 (shǔ, belong to / zodiac sign), 查 (chá, check/search), 簡單 (jiǎndān, simple).
- **Part 2**: 啊 (a, particle), 著 (zhe, aspect marker indicating ongoing state), 拿著 (názhe, holding), 燈籠 (dēnglóng, lantern), 講 (jiǎng, speak/tell), 講話 (jiǎnghuà, talk), 好玩 (hǎowán, fun), 大人 (dàrén, adult), 小孩 (xiǎohái, child), 元宵節 (Yuánxiāojié, Lantern Festival), 燈會 (dēnghuì, lantern exhibition), 虎 / 老虎 (hǔ / lǎohǔ, tiger).
- **Part 3**: 放 (fàng, place/put), 紙 (zhǐ, paper), 黑板 (hēibǎn, blackboard), 河 (hé, river), 湖 (hú, lake), 比賽 (bǐsài, competition/race), 贏 (yíng, win), 輸 (shū, lose), 排 (pái, line up/rank), 其他 (qítā, other), 鼠 / 老鼠 (shǔ / lǎoshǔ, rat/mouse), 蛇 (shé, snake), 猴 / 猴子 (hóu / hóuzi, monkey), 雞 (jī, rooster/chicken), 豬 (zhū, pig), 受歡迎 (shòu huānyíng, popular).

---

### Lesson 15 — Core Grammar Points (語法)
1. **Comparison with (不)一樣**:
   - Structure: `A 跟 B (不)一樣 (+ Vs)`
   - Examples:
     - 越南的生肖跟中國的有點不一樣。
     - 他的想法跟我不一樣。
2. **Durative Aspect Marker 著**:
   - Structure: `S + V1 + 著 + (O1) + V2 + O2` or `Location + V + 著 + Noun`
   - Examples:
     - 你手裡拿著什麼？
     - 桌上放著幾隻用紙做的動物。
     - 很多大人帶著小孩去看燈會。
3. **Immediate Sequence 一……就……**:
   - Structure: `S + 一 + V1 + 就 + V2`
   - Examples:
     - 很簡單，上網一查就知道了。
     - 我打算一下班就去看燈會。
     - 今天一進教室，就看到桌上放著動物。

---

## 3. Lesson 16: 「在台灣旅行」 (Traveling in Taiwan)

- **Label**: `Lesson 16`
- **Canonical Title**: `Traveling in Taiwan · 在台灣旅行`
- **Local Audio Path**: `output/official-audio/book1/B1-16-*.mp3`

### Audio Track Directory (Lesson 16)

| File Name | Drive File ID | Type | Content |
|---|---|---|---|
| `B1-16-1-1.mp3` | `1RABFMz0IGrpR-L3b7Lv6QbvrxOt0Fzan` | Dialogue 1 (Normal Speed) | 家樂, 國安 |
| `B1-16-1-2.mp3` | `1MpJIhPqW1XKo1kg50WMFkmtPb4Jj8cfT` | Dialogue 1 (Slow / Teaching) | 家樂, 國安 |
| `B1-16-1-3.mp3` | `1r5TRB1WNe3Uy1U72m4jMNASwwtWu-M0e` | Vocabulary 1 | 生詞 (Part 1) |
| `B1-16-2-1.mp3` | `1MslALJQadXvZVyunqKIXhmnF4cF_LLDG` | Dialogue 2 (Normal Speed) | 國安, 家樂 |
| `B1-16-2-2.mp3` | `1xkQH3vhxpZlWtbOyu4Mq1VcwlkB3x2wQ` | Dialogue 2 (Slow / Teaching) | 國安, 家樂 |
| `B1-16-2-3.mp3` | `1YgHI6G4-nMzp7PUkcUzuFXgyQlxwPR_F` | Vocabulary 2 | 生詞 (Part 2) |
| `B1-16-3-1.mp3` | `1w3rtM_3tIMgBU8uBPtK0n5FoRmpKOutA` | Short Reading (短文) | 介紹台灣 |
| `B1-16-3-2.mp3` | `1oF39cTttpAxzwXyQ8EtLVfFhFVnF_1fX` | Vocabulary 3 | 生詞 (Part 3) |

---

### Lesson 16 — Dialogue 1 (對話一)
- **Audio**: `B1-16-1-1.mp3`
- **Characters**: 家樂 (Jialé), 國安 (Guó'ān)

```text
家樂: 國安，這次學校放假，你有什麼計畫？
國安: 我還沒打算要做什麼。這次放假，沒有上次放得那麼久，只放三天假，我不知道去哪裡比較好。
家樂: 我覺得太魯閣不錯，有山又有河。
國安: 在哪裡？離台北遠不遠？
家樂: 在花蓮。花蓮在台灣東部，離台北有點遠，你可以坐火車去，也可以開車去，差不多四個小時。
國安: 你去過嗎？
家樂: 我小學六年級的時候去過，我很喜歡那裡。
國安: 那你打算去哪裡玩？
家樂: 我想去合歡山。報紙上寫，這幾天可能會下雪。
國安: 下雪？我還沒看過雪，合歡山在哪裡？
家樂: 在台灣的中部，日月潭也在附近。
國安: 日月潭很有名，我在書上看過，離合歡山近嗎？
家樂: 不遠，我想去玩三天兩夜，先去日月潭，再去合歡山。
國安: 你記得多照一些相片給我看！
```

**English Translation**:
- Jialé: Guo'an, school is going on vacation this time. Do you have any plans?
- Guó'ān: I haven't decided what to do yet. This break is not as long as the last one—only three days—so I don't know where it's best to go.
- Jialé: I think Taroko Gorge is great; it has both mountains and rivers.
- Guó'ān: Where is it? Is it far from Taipei?
- Jialé: It's in Hualien. Hualien is in eastern Taiwan, somewhat far from Taipei. You can take a train or drive there; it takes about four hours.
- Guó'ān: Have you been there?
- Jialé: I went when I was in sixth grade of elementary school. I liked it very much.
- Guó'ān: Where do you plan to go for fun?
- Jialé: I want to go to Hehuanshan. The newspaper says it might snow these few days.
- Guó'ān: Snow? I haven't seen snow before. Where is Hehuanshan?
- Jialé: In central Taiwan. Sun Moon Lake is also nearby.
- Guó'ān: Sun Moon Lake is very famous. I read about it in a book. Is it close to Hehuanshan?
- Jialé: Not far. I want to go for three days and two nights: go to Sun Moon Lake first, and then to Hehuanshan.
- Guó'ān: Remember to take more pictures for me to see!

---

### Lesson 16 — Dialogue 2 (對話二)
- **Audio**: `B1-16-2-1.mp3`
- **Characters**: 國安 (Guó'ān), 家樂 (Jialé)

```text
家樂: 放假的時候，你去太魯閣了嗎？
國安: 我本來要去那裡，可是因為沒有車票了，所以後來決定去高雄玩。
家樂: 高雄好玩嗎？
國安: 很好玩，我坐了三個半小時的火車，下了火車就坐捷運去西子灣了，那裡風景很漂亮。
家樂: 你應該搭高鐵去，這樣更快，只需要一個半小時。
國安: 好，我下次一定要坐高鐵。你呢？這次旅行怎麼樣？
家樂: 我玩得很開心，可是旅館的房間有點問題，浴室沒有水。
國安: 沒有水？那你怎麼洗澡？
家樂: 後來我換了房間，旅館老闆說付一半的錢就好了。
國安: 合歡山下雪了嗎？冷不冷？
家樂: 下雪了，很冷，風也很大，可是很好玩。你看，這是我照的相片。
國安: 你笑得好開心，風景真漂亮！
```

**English Translation**:
- Jialé: Did you go to Taroko during the vacation?
- Guó'ān: I originally intended to go there, but because there were no more train tickets, I later decided to go to Kaohsiung.
- Jialé: Was Kaohsiung fun?
- Guó'ān: Very fun! I took the train for three and a half hours, and as soon as I got off the train, I took the MRT to Sizihwan. The scenery there was gorgeous.
- Jialé: You should have taken the High Speed Rail (HSR); it’s much faster, taking only an hour and a half.
- Guó'ān: All right, I'll definitely take the HSR next time. How about you? How was your trip?
- Jialé: I had a great time, but there was a problem with the hotel room: the bathroom had no water.
- Guó'ān: No water? Then how did you take a shower?
- Jialé: Later I changed rooms, and the hotel owner said paying half price was fine.
- Guó'ān: Did it snow on Hehuanshan? Was it cold?
- Jialé: It did snow. It was very cold, and the wind was strong, but it was really fun. Look, these are photos I took.
- Guó'ān: You're smiling so happily, and the scenery is really beautiful!

---

### Lesson 16 — Reading (短文): 介紹台灣
- **Audio**: `B1-16-3-1.mp3`

```text
台灣四邊都是海，西邊有中國大陸，南邊有菲律賓。夏天沒有菲律賓那麼熱，冬天沒有中國北部那麼冷。
台灣不大，比荷蘭小一點，從北到南只有385公里。但是有山有海，風景漂亮的地方很多。而且交通很方便，從山上到海邊，不需要太多時間，有的外國人覺得這樣很有意思。
台灣最有名的城市是台北。台北的捷運又方便又乾淨，搭捷運上班上學的人很多，來旅行的人也很喜歡搭台北的捷運。
每年有很多外國人到台灣來旅行。他們喜歡去夜市，因為那裡的食物跟飲料非常多，也很熱鬧，還可以玩很多好玩的遊戲。最有名的食物是小籠包、牛肉麵跟珍珠奶茶，台灣人喜歡，很多外國人也很喜歡。
```

**English Translation**:
Taiwan is surrounded by the sea on all four sides, with Mainland China to the west and the Philippines to the south. Summer is not as hot as the Philippines, and winter is not as cold as northern China.
Taiwan is not big—a bit smaller than the Netherlands, only 385 kilometers from north to south. However, it has both mountains and the sea, with many scenic spots. Furthermore, transportation is very convenient: going from the mountains to the coast doesn't take much time, which some foreigners find fascinating.
Taiwan's most famous city is Taipei. Taipei's MRT is both convenient and clean. Many people ride the MRT to work and school, and travelers also enjoy taking it.
Every year, many foreigners travel to Taiwan. They like visiting night markets because there is a wide variety of food and drinks, the atmosphere is lively, and they can play many fun games. The most famous foods are soup dumplings (xiaolongbao), beef noodles, and bubble tea—loved by Taiwanese and foreigners alike.

---

### Lesson 16 — Vocabulary (生詞)
- **Part 1**: 旅行 (lǚxíng, travel), 放假 (fàngjià, have a holiday/vacation), 計畫 / 計劃 (jìhuà, plan), 這次 (zhè cì, this time), 上次 (shàng cì, last time), 下次 (xià cì, next time), 離 (lí, distance from), 東/西/南/北 (dōng/xī/nán/běi, east/west/south/north), 東部 (dōngbù, eastern part), 中部 (zhōngbù, central part), 小學 (xiǎoxué, elementary school), 年級 (niánjí, grade level), 報紙 (bàozhǐ, newspaper), 下雪 / 雪 (xiàxuě / xuě, to snow / snow), 下雨 / 雨 (xiàyǔ / yǔ, to rain / rain), 夜 (yè, night), 太魯閣 (Tàilǔgé, Taroko Gorge), 花蓮 (Huālián, Hualien), 合歡山 (Héhuānshān, Hehuanshan), 日月潭 (Rìyuètán, Sun Moon Lake).
- **Part 2**: 本來 (běnlái, originally), 原來 (yuánlái, as it turns out), 後來 (hòulái, later / afterwards), 搭 (dā, ride/take transport), 更 (gèng, even more), 浴室 (yùshì, bathroom/shower room), 廁所 (cèsuǒ, restroom), 洗手間 (xǐshǒujiān, washroom), 洗澡 (xǐzǎo, take a shower/bath), 換 (huàn, exchange/change), 付 (fù, pay), 一半 (yíbàn, half), 風 (fēng, wind), 笑 (xiào, smile/laugh), 高雄 (Gāoxióng, Kaohsiung), 西子灣 (Xīzǐwān, Sizihwan), 高鐵 / 台灣高鐵 (Gāotiě, High Speed Rail).
- **Part 3**: 邊 (biān, side), 中國大陸 (Zhōngguó Dàlù, Mainland China), 菲律賓 (Fēilǜbīn, Philippines), 荷蘭 (Hélán, Netherlands), 公里 / 公尺 / 公分 (gōnglǐ / gōngchǐ / gōngfēn, kilometer / meter / centimeter), 外國 (wàiguó, foreign country), 上學 (shàngxué, go to school), 夜市 (yèshì, night market), 食物 (shíwù, food), 遊戲 (yóuxì, game), 小籠包 (xiǎolóngbāo, soup dumpling).

---

### Lesson 16 — Core Grammar Points (語法)
1. **Distance Marker 離**:
   - Structure: `A 離 B 遠 / 近`
   - Examples:
     - 離台北遠不遠？
     - 學校離我家很近。
2. **Shift in Circumstance: 本來……後來……**:
   - Structure: `S + 本來 + Clause 1，(可是/但是) + 後來 + Clause 2`
   - Examples:
     - 我本來要去那裡，可是因為沒有車票了，所以後來決定去高雄玩。
     - 他本來想學日文，後來決定學中文。
3. **Sequence with Completed Action: “S + V + 了 + O” 就 …**:
   - Structure: `S + V1 + 了 + O1，就 + V2 + O2`
   - Examples:
     - 下了火車就坐捷運去西子灣了。
     - 吃了飯就去圖書館。
4. **Comparative Degree 更**:
   - Structure: `更 + Adj / Vs`
   - Examples:
     - 你應該搭高鐵去，這樣更快。
     - 他的中文比以前更好了。
5. **State/Manner Complement with 得**:
   - Structure: `S + V + 得 + Complement (很開心 / 好開心 / 很高興)`
   - Examples:
     - 我玩得很開心。
     - 你笑得好開心。

---

## 4. Vocabulary Blocks & Official Example Sentences (Rank 1 / Block Anchors)

In Modern Chinese textbooks, vocabulary entries are grouped into logical blocks/sets where an official example sentence illustrates the words. In RongWaps's example sentence ranking system (`src/utils/courseExamples.ts`), a block is defined as a sequence of cards in the same Part ending with a card containing an example sentence. The card with the sentence acts as the anchor (Rank 1: Same Block / Current Match).

### Lesson 15 Vocabulary Blocks & Example Sentences

#### Part 1
| Block Words | Official Example Sentence | Pinyin | English Translation |
|---|---|---|---|
| 生肖, 課 | 我們今天要學第十五課，老師會給我們介紹十二生肖。 | Wǒmen jīntiān yào xué dì shíwǔ kè, lǎoshī huì gěi wǒmen jièshào shí'èr shēngxiào. | We are going to study Lesson 15 today; the teacher will introduce the twelve Chinese zodiac signs to us. |
| 剛才, 動物 | 她很喜歡小動物，想要有一隻小狗。 | Tā hěn xǐhuān xiǎo dòngwù, xiǎng yào yǒu yì zhī xiǎogǒu. | She likes small animals very much and wants to have a puppy. |
| 打開, 課本 | 同學們，現在請打開課本，我們看第十五課。 | Tóngxuémen, xiànzài qǐng dǎkāi kèběn, wǒmen kàn dì shíwǔ kè. | Classmates, please open your textbooks now and let's look at Lesson 15. |
| 課文 | 這課的課文很有意思，我很喜歡。 | Zhè kè de kèwén hěn yǒuyìsi, wǒ hěn xǐhuān. | The text in this lesson is very interesting, I like it very much. |
| 原來 | A:對不起，我不小心拿了你的書？ B:原來書在你這裡，我剛才在教室裡找了好久。 | A: Duìbùqǐ, wǒ bù xiǎoxīn ná le nǐ de shū? B: Yuánlái shū zài nǐ zhèlǐ, wǒ gāngcái zài jiàoshì lǐ zhǎo le hǎojiǔ. | A: Sorry, did I accidentally take your book? B: So that's where my book was! I searched for it in the classroom for a long time just now. |
| 華人, 一樣 | 華人和日本人都有十二生肖，十二生肖的動物也一樣嗎？ | Huárén hé Rìběn rén dōu yǒu shí'èr shēngxiào, shí'èr shēngxiào de dòngwù yě yíyàng ma? | Both Chinese and Japanese people have the twelve zodiac animals. Are the animals of the twelve zodiac signs also the same? |
| 代表 | 華人用十二生肖代表每一年。他常常代表學校去參加游泳比賽，所以在學校非常有名。 | Huárén yòng shí'èr shēngxiào dàibiǎo měi yì nián. Tā chángcháng dàibiǎo xuéxiào qù cānjiā yóuyǒng bǐsài, suǒyǐ zài xuéxiào fēicháng yǒumíng. | Chinese people use the twelve zodiac signs to represent each year. He often represents the school in swimming competitions, so he is very famous at school. |
| 越南, 出生 | 我是2005年七月在越南出生的。 | Wǒ shì èr-líng-líng-wǔ nián qī yuè zài Yuènán chūshēng de. | I was born in Vietnam in July 2005. |
| 屬 | 1997年出生的人屬什麼生肖？ | Yī-jiǔ-jiǔ-qī nián chūshēng de rén shǔ shénme shēngxiào? | What zodiac animal sign do people born in 1997 belong to? |
| 啊 | A:中明，請問學校圖書館幾點關？ B:你不知道啊？圖書館晚上九點關。 | A: Zhōngmíng, qǐngwèn xuéxiào túshūguǎn jǐ diǎn guān? B: Nǐ bù zhīdào a? Túshūguǎn wǎnshàng jiǔ diǎn guān. | A: Zhongming, may I ask what time the school library closes? B: You don't know? The library closes at 9:00 PM. |
| 簡單 | 大家都覺得做這個菜不難，很簡單。 | Dàjiā dōu juéde zuò zhège cài bù nán, hěn jiǎndān. | Everyone thinks making this dish is not hard; it's very simple. |
| 查 | 我不知道那個地方怎麼去，所以應該先查查地圖。 | Wǒ bù zhīdào nàge dìfāng zěnme qù, suǒyǐ yīnggāi xiān cháchá dìtú. | I don't know how to get to that place, so I should check the map first. |
| *Trailing / Animals* | 羊, 馬, 兔/兔子, 龍 | *(Introduced directly in Dialogue 1 & Reading)* |

#### Part 2
| Block Words | Official Example Sentence | Pinyin | English Translation |
|---|---|---|---|
| 著 | 他手裡拿著禮物，在學校門口等著女朋友。 | Tā shǒulǐ názhe lǐwù, zài xuéxiào ménkǒu děngzhe nǚpéngyǒu. | He is holding a gift in his hand, waiting for his girlfriend at the school entrance. |
| 燈籠, 講 | 明天我要跟朋友去參加跨年活動，我還沒跟父母講這件事。 | Míngtiān wǒ yào gēn péngyǒu qù cānjiā kuànián huódòng, wǒ hái méi gēn fùmǔ jiǎng zhè jiàn shì. | Tomorrow I'm going with friends to a New Year's Eve event; I haven't told my parents about this yet. |
| 講話 | 他在跟家人談事情，已經講了三十分鐘的話了。 | Tā zài gēn jiārén tán shìqíng, yǐjīng jiǎng le sānshí fēnzhōng de huà le. | He is discussing matters with his family and has been talking for 30 minutes already. |
| 好玩 | 我記得去年跟幾個朋友一起打過籃球，真好玩。 | Wǒ jìdé qùnián gēn jǐ ge péngyǒu yìqǐ dǎ guò lánqiú, zhēn hǎowán. | I remember playing basketball with a few friends last year; it was really fun. |
| 大人, 小孩 | 最近感冒的人很多，大人、小孩都應該多注意身體。 | Zuìjìn gǎnmào de rén hěn duō, dàrén, xiǎohái dōu yīnggāi duō zhùyì shēntǐ. | Many people have caught colds recently; both adults and children should pay more attention to their health. |
| 元宵節, 燈會 | 元宵節燈會是華人新年的重要活動。 | Yuánxiāojié dēnghuì shì Huárén xīnnián de zhòngyào huódòng. | The Lantern Festival lantern carnival is an important celebration for Chinese New Year. |
| *Trailing / Animals* | 虎/老虎 | *(Introduced directly in Dialogue 2 & Reading)* |

#### Part 3
| Block Words | Official Example Sentence | Pinyin | English Translation |
|---|---|---|---|
| 放, 紙 | 桌子上放著很多張紙，都是弟弟要寫的書法作業。 | Zhuōzi shàng fàngzhe hěn duō zhāng zhǐ, dōu shì dìdi yào xiě de shūfǎ zuòyè. | There are many sheets of paper placed on the table, all calligraphy homework my younger brother needs to write. |
| 黑板, 河, 湖 | 黑板上畫著一條河、一個湖，學生們還想畫一些山和房子。 | Hēibǎn shàng huàzhe yì tiáo hé, yí ge hú, xuéshēngmen hái xiǎng huà yìxiē shān hé fángzi. | A river and a lake are drawn on the blackboard; the students also want to draw some mountains and houses. |
| 比賽, 贏, 輸 | 他跑得很快，如果跟他比賽，我沒有機會贏，一定會輸。 | Tā pǎo de hěn kuài, rúguǒ gēn tā bǐsài, wǒ méiyǒu jīhuì yíng, yídìng huì shū. | He runs very fast; if I compete against him, I have no chance of winning and will definitely lose. |
| 排 | 公園的音樂晚會快要開始了，可不可以請你們幫我排那些椅子？ | Gōngyuán de yīnyuè wǎnhuì kuàiyào kāishǐ le, kě bù kěyǐ qǐng nǐmen bāng wǒ pái nàxiē yǐzi? | The concert evening party in the park is about to start; could I please ask you to help me arrange those chairs? |
| 其他 | 我只參加過籃球比賽，其他運動比賽我都沒有經驗。 | Wǒ zhǐ cānjiā guò lánqiú bǐsài, qítā yùndòng bǐsài wǒ dōu méiyǒu jīngyàn. | I have only participated in basketball tournaments; I have no experience with any other sports competitions. |
| 鼠/老鼠, 蛇, 猴/猴子, 雞, 豬, 受歡迎 | 我同事說那家店的麵包很好吃，大人、小孩都喜歡，很受歡迎。 | Wǒ tóngshì shuō nà jiā diàn de miànbāo hěn hǎochī, dàrén, xiǎohái dōu xǐhuān, hěn shòu huānyíng. | My colleague said that shop's bread is delicious; both adults and children like it, so it's very popular. |

---

### Lesson 16 Vocabulary Blocks & Example Sentences

#### Part 1
| Block Words | Official Example Sentence | Pinyin | English Translation |
|---|---|---|---|
| 旅行 | 我喜歡去旅行，因為可以認識很多有趣的人。 | Wǒ xǐhuān qù lǚxíng, yīnwèi kěyǐ rènshí hěn duō yǒuqù de rén. | I like to travel because I can meet many interesting people. |
| 放假 | 下個月放四天假，我打算帶家人去日本玩。 | Xià ge yuè fàng sì tiān jià, wǒ dǎsuàn dài jiārén qù Rìběn wán. | There is a four-day holiday next month; I plan to take my family on a trip to Japan. |
| 計畫 | 他的計畫是畢業以後到美國去工作。 | Tā de jìhuà shì bìyè yǐhòu dào Měiguó qù gōngzuò. | His plan is to go work in the United States after graduating. |
| 這次, 上次, 下次 | 上次我們吃牛肉麵，這次也吃牛肉麵，下次吃別的吧。 | Shàng cì wǒmen chī niúròumiàn, zhè cì yě chī niúròumiàn, xià cì chī bié de ba. | Last time we ate beef noodles, this time we also ate beef noodles; let's eat something else next time. |
| 離 | 那家新的百貨公司離這裡遠嗎？ | Nà jiā xīn de bǎihuò gōngsī lí zhèlǐ yuǎn ma? | Is that new department store far from here? |
| 東, 西, 南 | A:從學校到博物館去，應該往哪個方向走？ B:我看過地圖，應該往南走。 | A: Cóng xuéxiào dào bówùguǎn qù, yīnggāi wǎng nǎge fāngxiàng zǒu? B: Wǒ kàn guò dìtú, yīnggāi wǎng nán zǒu. | A: To go from school to the museum, which direction should we head? B: I looked at the map; we should head south. |
| 北, 部 | 放假的時候，很多台灣人喜歡到東部去玩。 | Fàngjià de shíhou, hěn duō Táiwān rén xǐhuān dào dōngbù qù wán. | During vacations, many Taiwanese people like to travel to the eastern region. |
| 中部 | 從中部坐車到南部去，差不多要兩個小時。 | Cóng zhōngbù zuòchē dào nánbù qù, chàbùduō yào liǎng ge xiǎoshí. | Taking the bus from the central region to the south takes about two hours. |
| 小學, 中學, 大學 | 我們從小學到大學都是同學，也是很好的朋友。 | Wǒmen cóng xiǎoxué dào dàxué dōu shì tóngxué, yě shì hěn hǎo de péngyǒu. | We have been classmates from elementary school all the way through university, and we are also very good friends. |
| 年級 | 我弟弟是小學四年級的學生。 | Wǒ dìdi shì xiǎoxué sì niánjí de xuéshēng. | My younger brother is a fourth-grade elementary school student. |
| 報紙 | 爸爸每天早上一起床就看報紙。 | Bàba měi tiān zǎoshàng yì qǐchuáng jiù kàn bàozhǐ. | Dad reads the newspaper every morning as soon as he gets up. |
| 份, 下雪, 雪 | 因為最近常常下雪，所以交通很不方便。 | Yīnwèi zuìjìn chángcháng xiàxuě, suǒyǐ jiāotōng hěn bù fāngbiàn. | Because it has been snowing often recently, transportation is very inconvenient. |
| 下雨, 雨 | 從昨天晚上到現在，已經下了十個小時的雨了。 | Cóng zuótiān wǎnshàng dào xiànzài, yǐjīng xià le shí ge xiǎoshí de yǔ le. | From last night until now, it has been raining for ten hours already. |
| 夜 | 我跟朋友這次去英國玩了八天七夜。 | Wǒ gēn péngyǒu zhè cì qù Yīngguó wán le bā tiān qī yè. | My friend and I traveled to the UK this time for eight days and seven nights. |
| *Trailing / Locations* | 太魯閣, 花蓮, 合歡山, 日月潭 | *(Introduced directly in Dialogue 1)* |

#### Part 2
| Block Words | Official Example Sentence | Pinyin | English Translation |
|---|---|---|---|
| 本來/原來, 後來 | 我今天本來想去看電影，後來下雨就沒去了。 | Wǒ jīntiān běnlái xiǎng qù kàn diànyǐng, hòulái xiàyǔ jiù méi qù le. | I originally intended to go see a movie today, but later it rained so I didn't go. |
| 搭 | 聽說高鐵很快，你搭過沒有？ | Tīngshuō gāotiě hěn kuài, nǐ dā guò méiyǒu? | I heard the High Speed Rail is fast; have you ever taken it? |
| 更 | 今年的表演比去年的更有意思，我覺得你應該來看。 | Jīnnián de biǎoyǎn bǐ qùnián de gèng yǒuyìsi, wǒ juéde nǐ yīnggāi lái kàn. | This year's performance is even more interesting than last year's; I think you should come see it. |
| 浴室, 廁所/洗手間 | 捷運站的洗手間外面有很多人在排隊，你要去嗎？ | Jiéyùnzhàn de xǐshǒujiān wàimiàn yǒu hěn duō rén zài páiduì, nǐ yào qù ma? | There are many people lining up outside the MRT station's washroom; do you want to go? |
| 洗澡 | 哥哥洗澡以後都先喝一瓶牛奶再睡覺。 | Gēge xǐzǎo yǐhòu dōu xiān hē yì píng niúnǎi zài shuìjiào. | After taking a shower, older brother always drinks a bottle of milk before going to bed. |
| 換 | 我想先換衣服再去運動。 | Wǒ xiǎng xiān huàn yīfu zài qù yùndòng. | I want to change clothes first before going to exercise. |
| 付 | 你先幫我付，我明天再給你錢。 | Nǐ xiān bāng wǒ fù, wǒ míngtiān zài gěi nǐ qián. | You pay for me first, and I will give you the money tomorrow. |
| 一半/一半兒 | 為什麼她咖啡喝了一半就不喝了？ | Wèishénme tā kāfēi hē le yíbàn jiù bù hē le? | Why did she stop drinking her coffee after drinking half of it? |
| 風 | 晚上的風很舒服，我們一起出去走走吧。 | Wǎnshàng de fēng hěn shūfú, wǒmen yìqǐ chūqù zǒuzǒu ba. | The breeze at night is very pleasant; let's go out for a walk together. |
| 笑 | 這張照片裡的人都笑得很開心。 | Zhè zhāng zhàopiàn lǐ de rén dōu xiào de hěn kāixīn. | The people in this photo are all smiling very happily. |
| *Trailing / Locations* | 高雄, 西子灣, 高鐵, 台灣高鐵 | *(Introduced directly in Dialogue 2)* |

#### Part 3
| Block Words | Official Example Sentence | Pinyin | English Translation |
|---|---|---|---|
| 邊/邊兒 | 左邊的照片比右邊的好看。 | Zuǒbiān de zhàopiàn bǐ yòubiān de hǎokàn. | The photo on the left looks better than the one on the right. |
| 中國大陸, 菲律賓, 荷蘭, 公里 | 台灣從北到南有三百八十五公里。 | Táiwān cóng běi dào nán yǒu sān-bǎi-bā-shí-wǔ gōnglǐ. | Taiwan is 385 kilometers from north to south. |
| 公尺, 公分, 外國 | 在外國跟在自己國家的生活一定不太一樣。 | Zài wàiguó gēn zài zìjǐ guójiā de shēnghuó yídìng bú tài yíyàng. | Living in a foreign country is definitely somewhat different from living in one's own country. |
| 上學 | 我每天上學以前，一定先在家吃早飯。 | Wǒ měi tiān shàngxué yǐqián, yídìng xiān zài jiā chī zǎofàn. | Every day before going to school, I definitely eat breakfast at home first. |
| 夜市 | 夜市裡有很多有名的食物，又便宜又好吃。 | Yèshì lǐ yǒu hěn duō yǒumíng de shíwù, yòu piányí yòu hǎochī. | There is a lot of famous food in night markets, both cheap and delicious. |
| 食物 | 夏天的時候，食物不能在外面放太久。 | Xiàtiān de shíhou, shíwù bù néng zài wàimiàn fàng tài jiǔ. | During summer, food cannot be left outside for too long. |
| 遊戲 | 他喜歡玩手機遊戲，差不多每天玩兩個小時。 | Tā xǐhuān wán shǒujī yóuxì, chàbùduō měi tiān wán liǎng ge xiǎoshí. | He likes playing mobile phone games, playing for about two hours almost every day. |
| *Trailing / Food* | 小籠包 | *(Introduced directly in Reading)* |

---

## Reading curriculum audit (Book 1)

How the reader chooses the grammar and vocabulary it shows for a reading, what
was verified against a source, and what still needs the printed book. The
sentence-example coverage audit for readings lives in `COURSE_EXAMPLES.md`.
Reproduce with:

```bash
npx tsx scripts/auditReaderCurriculum.ts   # grammar + advisory vocabulary report
npm test                                   # includes the snapshot + fixture suites
```

### Structure: verified clean

| Check | Result |
|---|---|
| Every grammar part's source dialogue resolves to exactly one reading (`audioReference`) | 33/33 |
| That reading sits on the same dialogue number as the part (`partId`) | 33/33 |
| Grammar page printed pages never run backwards within a part | pass |
| Every grammar page has a reviewed usage rule or a declared `undetectable` reason | 76/76 |
| Every reading resolves a non-empty target word list from its own vocabulary part | 48/48 |
| Every duplicated vocabulary surface has a reviewed sense rule for each taught entry | 77/77 |
| Per-reading grammar detections match the reviewed snapshot | `tests/fixtures/readerGrammarUsage.json` |
| Per-reading in-text words and sense resolutions match the reviewed snapshots | `tests/fixtures/readerStudyTargets.json`, `tests/fixtures/readerVocabularySense.json` |
| Matched clause ranges (the grammar locate highlight) match the reviewed snapshot | `tests/fixtures/readerGrammarMatches.json` |

The mapping is exact because each course part embeds its source dialogue with
the reading's own audio reference and printed pages. The reader therefore knows
what a text teaches from data, never from numbering guesses: used pages show in
normal ink, the rest dim, and the short essays that have no grammar part of
their own rely on detection alone.

### Grammar

- Inventory source: the grammar pages themselves (`content/grammar/*.json`)
  carry the book's printed page numbers, so each part can be compared against
  the printed book.
- **Lessons 15–16 verified** against the source appendix in
  `docs/OFFICIAL_AUDIO_SOURCES.md` (§Lessons 15 & 16): Lesson 15 = 跟…(不)一樣 /
  著 / 一……就……, Lesson 16 = 離 / 本來…後來 / 了…就 / 更 / 得-complement. The
  app's five Lesson 16 pages match, and its numbering follows the printed page
  order rather than the appendix's list order.
- **Lessons 1–2 partially verifiable**: the official CLC trial platform exposes
  an e-book sample of two Book 1 lessons (Drive id
  `13AaR3z8Jll2duFxZlo_oQKwANRkqKau`), but the folder is not fetchable without
  the CLC grant, so dialogue/vocabulary/grammar were not re-verified here.
- **Lessons 3–14 unverified against a source.** No public per-lesson grammar or
  vocabulary list was found (TKU trial platform materials, the 時代華語 teaching
  Facebook group, Quizlet/Anki decks, university syllabi). Their claims are
  therefore limited to: dialogue text pages, part grouping, and page order —
  all structurally checked above.
- Detection review: the reviewed snapshot records every badge the app can
  produce today. Dialogues never badge pages of another part by accident. One
  dialogue never uses its part's marker at all and is listed in
  `tests/readerGrammarUsage.test.ts` (`KNOWN_DIALOGUE_RULE_GAPS`): Lesson 12
  dialogue 1 does not use 對. (Lesson 7's 從 … / 到 … route is split across
  paragraphs, so fragment evidence — start + motion and destination — now
  evidences that page.)
- Every grammar page carries authored slot evidence instead of a blanket
  `undetectable`: S-V-O, time before the action, description + 的, 在 + place +
  action, 會 + learned skill / expected future, 有點 + state, owner 的,
  want/like before the action, topic fronting, activity-first comments,
  好／難 + verb, 在 + action, modifier 的, 多／少 + action, and the 過
  experience particle (each pinned by positive/negative fixtures).
  `detectGrammarUsage` also records the clause ranges each rule matched
  (target pages included), which the Study Guide uses to highlight a hovered
  grammar point in the reading; those ranges are pinned in
  `tests/fixtures/readerGrammarMatches.json`. Rules report **every** occurrence
  in a sentence, so a sentence with several clock times (or 的 phrases, V過
  forms, durations, direction words) paints all of them, and reduplication
  never crosses a clause boundary.
- The Study Guide grammar card lists the whole lesson, separated per part: the
  reading's own part first (`PART N`, normal ink), then the other parts labelled
  `PART N` when later and `PART N REVIEW` when earlier, all dimmed whether or
  not the text uses them. Essays (no own part) keep the same per-part grouping
  with used pages in normal ink and the rest dimmed. Hovering (desktop) or
  pressing and holding (mobile drawer) a row still highlights only the clause(s)
  that carry the pattern — dimmed rows included — painted in the grammar card's
  yellow so it reads clearly.
- Lesson 1–6 rules were re-read against the texts and extended where the
  pattern was present but unmatched: 是 + identity for `B1L01-G01` (我是日本人),
  packed clock numbers for `B1L02-G01` (十二點), 見 for `B1L02-G02` (明天見), a
  fuller measure-word list for `B1L03-G01`, sentence-initial `這種`/`那種` for
  `B1L03-G03`, and colour descriptions for `B1L03-G04` (白色的衣服).
- Lessons 7–16 got the same pass: the seven structural pages became detectable
  (activity-first, 好／難 + verb, 在 + action, modifier 的, 多／少 + action,
  會 expected future, 過 experience), and the scan fixed travel-method
  evidence (`B1L07-G02`), long 從 … 到 … time ranges (`B1L09-G02`, gap 5 → 8),
  多久 durations (`B1L14-G01/G02`), 得 + 那麼／這麼 complements (`B1L16-G05`,
  `B1L06-G02`), and sentence-start anchors on the number/又/duration rules.
  The follow-up pass also stopped `B1L13-G05` counting `上個星期` / `下個星期`
  as durations (a counted number must precede 個) and widened the `B1L13-G02`
  and `B1L15-G01` gaps so long start/comparison phrases stay covered.

### Vocabulary

- The reader shows the reading's own course-part word list (`B1L01-1-xx` →
  part 1, etc.), with words that actually occur in the text marked and listed
  first. In-text matching is owned by `src/utils/vocabularyMatching.ts` and runs
  on the reader's own word segmentation as a span of whole chunks — never a
  substring — so 愛 is never marked from 可愛, while a pack compound authored
  across pinyin words (`珍珠奶茶` = `zhēnzhū nǎichá`) and slash/optional
  alternates (`你好/妳好`, `想（要）`) still count.
- Hovering (desktop) or tapping (mobile drawer) a word row locates it in the
  text and highlights every occurrence; a press-and-hold in the drawer opens
  the dictionary instead.
- Words taught more than once with different meanings carry authored sense
  rules (`src/data/vocabularySenseRules.ts`, matched by
  `src/utils/vocabularySense.ts` on the same token evidence as the grammar
  rules): the row says `Here: <meaning> · Lesson N` when the text evidences a
  sibling sense, or `Sense unclear · also …` when the senses cannot be told
  apart (e.g. 會 ability vs expected future, declared `undetectable`).
- Advisory audit (`scripts/auditReaderCurriculum.ts`) walks every reading and
  reports word tokens that no vocabulary row up to that lesson covers. It
  over-reports sub-word fragments on purpose (it compares tokens, while the
  pack lists whole words), so the output is a review queue, not a defect list.
- Classified findings from the current run:
  1. **Compound/derivation fragments** — most items are parts of a taught word
     that the segmenter split (游 ⊂ 游泳, 唱 ⊂ 唱歌, 綠 ⊂ 綠茶, 話 ⊂ 說話,
     排/隊 ⊂ 排隊, 睡/起 ⊂ 睡覺/起床, 開/門 ⊂ 開心/門, 桌 ⊂ 桌子, 找 ⊂ 找錢)
     or transparent derivations (看看/查查/穿穿, 拿著/放著/帶著, 同學們,
     年輕人, 外國人, 麵包店).
  2. **Compounds the pack encodes only as parts** — 看書 (看 + 書), 吃飯
     (吃 + 飯), 寫字, 半年, 開門, 右轉, 音樂會, 車票, 手裡, 兔年/貓年,
     星期六/禮拜六, 有點兒, 每天, 這個, 沒有, 哪些, 最受歡迎. These are
     derivations the learner can read, but the pack could carry them explicitly
     if they should be practiced as items.
  3. ~~**Segmentation defects worth a data fix**~~ — fixed 2026-09-21: Lesson
     15's essay fragments (屬什 / 麼, 到了元 / 宵節) came from corner brackets
     `「」` not being punctuation in `PUNCTUATION_REGEX`, so they consumed pinyin
     syllables and shifted the character↔pinyin alignment for the rest of the
     paragraph. With them treated as punctuation the essay segments correctly
     (什麼, 元宵節, 燈籠, 十二生肖); no data change was needed, and a regression
     test pins the chunks.

### What still needs the book

- Grammar inventories for lessons 3–14 (last verified: 1–2 sample, 15–16).
- Vocabulary part membership for lessons 3–14, plus the deliberate authoring
  decision on the compounds listed in §3.2.
- Source verification of the authored sense rules (they are reviewed against
  the app's own readings, not against the printed book's vocabulary list).

### Book 3 dialogue audio

- `node scripts/audio/downloadBook3VocabularyTracks.mjs --dialogue` downloads the 32 official
  dialogue tracks (`B3-LL-P-1.mp3`) to ignored `output/official-audio/book3/`.
- `output/venv/bin/python scripts/audio/align_mms.py --book 3` force-aligns
  `content/readings/book-3.json` to the untrimmed tracks (Whisper finds line 1 after the spoken
  title) → `content/dialogueAlignment-book3.json`. A reading averaging below 0.85 is marked
  unmatched: its authored text doesn't follow the recording.
- `npm run content:export` attaches each matched line's clip (the `B3-…mp3` R2 file) to the Book 3
  readings pack; unmatched lines keep their studio recording.
