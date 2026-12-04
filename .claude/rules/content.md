---
paths:
  - "content/**"
  - "scripts/**"
  - "public/data/**"
  - "src/data/**"
  - "tests/content/**"
  - "tests/pipeline/**"
---
# Content and pipeline rules

- `public/data/` packs are generated: regenerate with the npm script and commit the manifest with them. Reference content is pack-first (`public/data/...` through `staticContentService`, kept in memory and in the browser's own saved copies) with database fallbacks.
- After lesson or grammar content changes: `npm run content:validate`. Content QA: `jev:qa:words`, `jev:qa:grammar`.
- Course-example changes: `course-examples:preview`, then `jev:qa:course` (changed preview records by default), inspect its review queue against the OCR source and scans, regenerate with `course-examples:export`, then run the coverage and content tests (`docs/TESTING.md`, `docs/COURSE_EXAMPLES.md`).
- Jev is a judge, not an author. A model verdict never generates missing pinyin, rewrites source content, sets a verification flag, or bypasses a source or future-content guard, because the printed book is the only proof. Pinyin that sounds plausible is not pinyin checked against the page. Without the evidence, the record stays unverified.
- Jev QA caches must match the current evidence, question definitions and model; an old ID does not show that changed content was reviewed. Thresholds route reviews; they don't prove fidelity to the textbook.
- Grammar is source-first and reading-centred: the source Reading is stored once and grammar points are grouped in the same Part. Read `docs/GRAMMAR_LESSON_TEMPLATE.md` and `docs/DECISIONS.md` before changing grammar screens or data; authoring rules are in the `grammar-author` skill.
- Spelling (owner, 2026-11-26): 表示 is biǎoshì. What we write ourselves (examples, tests, explanations, pages) says 台灣; text copied from the textbook keeps its printed form (the books print both 台灣 and 臺灣), and official names and dictionary headwords keep theirs. A recording is keyed by its sentence's characters, so a respelling moves the key in `content/audio/` too.
- Lessons aim to be creative, interactive and easier than the book while faithful to it; beginners first; varied per lesson, not one repeated template.
- Audio and karaoke: `docs/reference/OFFICIAL_AUDIO_SOURCES.md`.
- Memory hooks are authored in `content/memory-hooks/` (`characters/` and `words/`, one file per book) and built into packs with `npm run hooks:packs`, which checks every character entry against the stroke data. Nothing is generated for learners at run time. The hook rules (history first, a drawing stays one drawing, a made-up link is labelled a memory trick, words add up or are explained plainly) are the owner's: `scripts/memory-hooks/README.md`.
- Scripts read secrets from env and config files and never print them.
- Simple definitions (`content/vocabulary/simpleDefinitions.json`) have their own rules: `.claude/rules/simple-definitions.md`.
