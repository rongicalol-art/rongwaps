# Shared Widget Catalog

`src/lib/widgets/` holds presentation-first UI used by 2+ features. Import from the barrel (`../lib/widgets`); the barrel mirrors this catalog. Feature-only UI lives beside its screen or in `src/features/<domain>/`.

## Rules

- Widgets take data and callbacks via props. No fetching, no feature stores, no direct service imports.
- Use `ui-*` / `brand-*` / `feedback-*` tokens, token radii and shadows. No hardcoded hex, no manual `ring-*` stacks (`docs/DESIGN_TOKENS.md`). Keep `.focus-ring`, keyboard nav, reduced motion, loading/empty/error and long-text behavior.
- Never hand-roll what a widget owns: `fixed inset-0` + nav padding (use `WorkspaceWindow`), the popover surface (`popover-surface` in `src/index.css`), on/off rows (`SwitchRow`), header fade recipes (`ScreenHeader` `variant` + `tone`).
- Canvas ownership: `LayoutShell` paints the workspace canvas. Route containers and in-flow headers stay transparent; only full-screen windows and sticky fades reference canvas tokens. Loading/empty/error surfaces inherit the tone of the window they live in (`LoadingScreen` `tone`).
- Icons: add a semantic name to `AppIcon` rather than importing another icon set.
- Compound widgets `Drawer` and `DetailShell` also accept single-tag usage; `Dialog` and `FloatingDock` are compound only.

## Actions and selectors

| Widget | File | Purpose / notes |
| --- | --- | --- |
| ActionButton | `ActionButton.tsx` | Text action: `primary` `secondary` `quiet` `danger` `success` `warning`; `sm`/`md`/`lg`, `radius` (`control` default, `feature` for 24px media tiles), `fullWidth`, `loading`, `edgeColor`. A button that opens a window with its own loader (practice, grammar, reader) opens it at once, so only one loader shows. A button that opens a screen without one (lesson window, grammar exercise) pairs `loading` with `useReadyAction` (`src/hooks/`): the screen opens once ready, loading shows after 150 ms, and after 4 s it opens anyway. One dominant action per surface. Labels default to ALL CAPS (`font-black uppercase tracking-wider`, set by the widget); call sites may opt out with `normal-case tracking-normal` for compact icon+word buttons (e.g. the quiz's Slow button). `secondary` and `quiet` labels take the book accent (`brand-primary-deep`), `quiet` has no box or depth. |
| IconActionButton | `IconActionButton.tsx` | Icon utility button; `icon` and `label` required (label = accessible name + tooltip). |
| KeyChip | `KeyChip.tsx` | Keyboard hint hanging after a button label (`Space`, `1`); place inside a `relative` label span; shown only on precise pointers, never touch; `visible={false}` removes it. |
| EdgeNavButtons | `EdgeNavButtons.tsx` | Invisible left/right tap zones for card/writing screens; `half` or `edge` mode. |
| SegmentedControl | `SegmentedControl.tsx` | Exclusive mode picker; requires `value`, `options`, `onChange`, `ariaLabel`. |
| SettingsDropdownPicker | `SettingsDropdownPicker.tsx` | Labelled tactile select for settings; snaps stored numeric values to nearest option. |
| ToggleSwitch | `ToggleSwitch.tsx` | Presentational on/off switch (`aria-hidden`); render inside a row `<button role="switch">`. |
| SwitchRow | `ToggleSwitch.tsx` | Full-width popover on/off row (`label`, `checked`, `onToggle`, `tinted`). |
| FolderSvg | `FolderSvg.tsx` | Library folder glyph; `isStarred`, `hasPlus`; size via `aspect-[25/21]` wrapper. |

## Icons, flags, branding

| Widget | File | Purpose / notes |
| --- | --- | --- |
| AppIcon | `AppIcon.tsx` | Semantic icon gateway (Phosphor + in-house glyphs/status badges). Includes semantic `camera` and `upload` controls. Decorative by default; pass `title`/`aria-label` to make it `role="img"`. |
| SpeakerIcon | `SpeakerIcon.tsx` | The speaker on tap-to-hear buttons. `status` from `useAudioPending` (`claim(key)` before playing, `status(key)`): `loading` = small spinner while the recording is fetched (only after 200ms, so cached clips never flash), `playing` = three sound bars while it plays. |
| BrandWordmark | `BrandWordmark.tsx` | 文 tile + wordmark; `name`, `collapsed`. |
| CountryFlag | `CountryFlag.tsx` | Vector flag by `code` (`GB` `ID` `JP` `US`); no emoji flags. |
| PlayfulNavIcon | `PlayfulNavIcon.tsx` | Flat illustration icon: nav (`books` `dictionary` `library` `profile` `favorite`, …) and quiz types (`meaning` `listening` `characters` `quiz` `trueFalse` `build`); `challenge` (lightning) for quiz races. `preloadPlayfulNavIcons()` loads the files ahead (at idle after boot, and before the lesson window opens). |
| Avatar / AvatarStack | `AvatarStack.tsx` | Initials on a profile avatar colour (`avatarStyle`), optional live dot; `AvatarStack` overlaps up to `max` faces then "+N" and renders nothing when empty. Study together faces (Books tiles, lesson window, practice header, rooms). |
| ProfileCover | `ProfileCover.tsx` | `coverStyle(preset, image?)` paints a profile cover (uploaded photo, else the preset colour); `ProfileCoverGlyphs` draws the faint character pattern, sized by `className`. Own profile and classmate visits. |
| RongWapsCharacterPortrait | `RongWapsCharacterPortrait.tsx` | 1:1 character bust; requires `character` + `label`. |
| PosBadge | `PosBadge.tsx` | Part-of-speech tag with hover explainer; renders nothing without `pos`. |

## Dialogs, drawers, docks, menus

| Widget | File | Purpose / notes |
| --- | --- | --- |
| ActivityModalWrapper | `ActivityModalWrapper.tsx` | Workspace-bounded activity dialog; requires `id`, `ariaLabel`, `onClose`. |
| Dialog | `Dialog.tsx` | Modal primitive; `Dialog.Root/Backdrop/Content/Header/Title/Description/Close/Body`; `size` and `depth` tiers, focus trap, portal. |
| Drawer | `Drawer.tsx` | Bottom sheet below `md` (drag-dismiss), floating card at `md+`, or a full-height, square right dock flush with the screen edge via `mdPlacement="side"` (add `phoneSheet` to keep the bottom sheet below `md`); opens and closes instantly; `tone` `surface`/`practice`/`canvas`; `Drawer.Root/Backdrop/Content/Title/Close/Body`. |
| WorkspaceWindow | `WorkspaceWindow.tsx` | Frame for any surface taking over the workspace (Reader, Grammar, details, settings). `tone`; `layer` `overlay`/`window`/`window-detail`. Open/close motion comes from `windowMotion.ts` (`sheet`/`focus`/`pop`/`rise` all use a 120ms fade; reduced motion is instant). The frame owns the open motion: content inside mounts without its own entrance, defaulted by layer; never pass raw motion props. |
| DetailShell | `DetailShell.tsx` | Workspace-bounded detail view; `.Root/.Scroller/.Content/.Floating`. `windowed` opens it as its own `WorkspaceWindow`. |
| ConfirmationDialog | `ConfirmationDialog.tsx` | Destructive confirm on `Dialog`; focus starts on Cancel; `children` + `confirmDisabled` for type-to-confirm. |
| ResumeDialog | `ResumeDialog.tsx` | Opens before a flashcard/quiz window that has saved progress (gate: `useResumeLaunch`), including quiz question 1 and full-deck missed-word reviews. A Mixed-format quiz tapped directly gets it from the quiz type picker instead (Continue quiz or New quiz, per type). First positions save immediately. Icon, title, position line, optional bar, Continue (primary) or Start over. Copy comes from `resumeCopy` in `utils/srs/resumeState.ts`. |
| DropdownMenu / DropdownMenuItem | `DropdownMenu.tsx` | Keyboard-navigable `popover-surface` menu. |
| ContextMenu / useMenuTrigger | `ContextMenu.tsx` | Right-click or touch long-press menu at the pointer (Library folders and cards, Books lesson cards); `useMenuTrigger` swallows the click that ends a long press. |
| SettingsPopover | `SettingsPopover.tsx` | Icon-button trigger with a small `popover-surface` settings panel (switches, segmented controls); outside click or Escape closes it. Children may take `close`. Use `DropdownMenu` for lists of menu items. |
| ErrorBoundary | `ErrorBoundary.tsx` | Render fallback; `fallback`, `fallbackClassName`. Mounted in `main.tsx` and per tab screen. |
| FloatingDock | `FloatingDock.tsx` | `.Root/.Pill` bottom dock; the pill fades to a ghost when idle. Practice dock placement: `getPracticeDockLayout` in `src/screens/activities/components/practiceDockLayout.ts`; mode controls portal into this dock, never a second one. |

## Feedback, progress, loading

| Widget | File | Purpose / notes |
| --- | --- | --- |
| AlertBanner | `AlertBanner.tsx` | `variant` danger/warning/info/success; `title`, `onDismiss`, action slot. |
| TopToast | `TopToast.tsx` | Notice card that drops in at the top (top-right from `md`), same card and spring as the quiz-invite toast: `icon`, `title`, `message`, quiet dismiss plus an optional primary action; `open` drives enter/exit; `inline` for DEV previews. Used by the legal-update, new-version and can't-save-on-this-device notices. |
| EmptyState | `EmptyState.tsx` | Icon badge + headline + copy + optional action; `compact` for drawers. |
| LoadingScreen | `LoadingScreen.tsx` | Shared loader: `fullScreen`, `inline`, `tone` (`canvas`/`practice`) match the surface being prepared. Windows use `useOpenPhase` (150ms hold; ready content appears immediately). Shows large audio bars (the `ActionButton` loading look) in CSS on every device. |
| AudioPreparation | `AudioPreparation.tsx` | "Getting audio ready" before the quiz's audio-led rounds (the lesson test waits on its part intro instead): `AudioBlocks` (a row of tactile blocks that fill in the book colour as recordings download, `progress` from `audioService.preload`), then on `error` "Audio couldn't load" with Retry; `onBack` cancels. |
| LottiePlayer | `LottiePlayer.tsx` | Branded motion only. Takes `loadAnimationData`, a module-level lazy import. Until loaded it is an empty box of its final size (no spinner); JSON + lottie-react are cached at module level (`preloadLottie`). Pauses outside the viewport or in a hidden tab, respects reduced motion, and renders authored frames without subframe interpolation. Course art plays once when selected; loading indicators may loop. |
| Skeleton | `Skeleton.tsx` | Generic placeholder. |

## Headers and shells

| Widget | File | Purpose / notes |
| --- | --- | --- |
| ScreenHeader | `ScreenHeader.tsx` | Study/window header. `variant`: `bar` (in-flow), `window` (sticky fade, full-viewport windows), `panel` (detail windows), `frosted` (translucent, Reading Mode). Fade/frost take `tone`. Width defaults `maxWidth="none"`. |
| ScreenLayout | `ScreenLayout.tsx` | Screen content wrapper (padding/width). |
| SectionEyebrow | `SectionEyebrow.tsx` | Uppercase section label; `count`, `icon`, `action`. |
| StickyWorkspaceHeader | `StickyWorkspaceHeader.tsx` | Sticky fade header for Books/Dictionary/Library (menu/back/search slots). |

## Teaching and metrics

| Widget | File | Purpose / notes |
| --- | --- | --- |
| ContextualChineseText | `ContextualChineseText.tsx` | Grammar/exercise text using SmartSentence; requires `onOpenWord`; authored tokens win; optional `wordClassName` selects the sentence face without changing study-font settings. |
| ReferenceRow | `ReferenceRow.tsx` | Row for reference sheets: glyph, pinyin over meaning, meta, `loading`; `accentClassName` tints glyph. |
| CharacterGlyph | `CharacterGlyph.tsx` | Character glyph with a puzzle-piece fallback when the active Chinese font cannot render it. |
| LevelTag | `LevelTag.tsx` | Course `Bk1 · L3` or TOCFL fallback from `ResolvedLevel` (`resolveLevel`/`useLevel`, `src/utils/lesson/levels.ts`); `row` or `chip`. One scale everywhere: Novice, A1 … C2, Rare. Guessed levels (`estimate`) never render (`shownLevel`). `chip` with `onClick` is a button; `levelExplanation` is its one-line meaning. Lesson wins over TOCFL. |
| SearchField | `SearchField.tsx` | Pressable search field with a clear button that appears once there is text; `large` for the dictionary, `inputRef` to refocus after clearing. |
| Reading, ReadText, ReadingUnder | `Reading.tsx` | Every pinyin or zhuyin a learner sees, in the style they chose (`ReadingStyleProvider` in the app shell; pinyin outside it). `Reading`: a reading on one line (`both`: zhuyin and pinyin, where a word is looked up). `ReadText` + `ReadingUnder`: Chinese with pinyin on a line under it, or zhuyin beside its characters. `useSyllablesBeside` gives `SmartSentence`/`ContextualChineseText` their `syllables`; `useReadingText`, `useReadingsInText` and `useChoiceText` do labels, explanations and quiz answers. `WithZhuyin` is one character with its column. `tests/unit/readingsShown.test.ts` fails when a screen prints a reading itself. |
| SmartSentence | `SmartSentence.tsx` | Shared Chinese lookup and tooltip; authored `tokens`, `highlightTerms`, validated word boundaries; hover/focus and dictionary click. Marked as Chinese (`lang` from `characterPreference`); each word button is named by its word. |
| TranslationLines | `TranslationLines.tsx` | A translation one line per speaker with the label (A, B…) hanging in the margin; place inside the styled translation `<p>`/`<span>`. |

Performance behavior: `ScreenHeader` translates a full-width rounded fill behind the track mask rather than animating width, preserving the rounded end without scaling distortion. Its inset highlight shares the same spring and review story timer; reduced motion jumps directly to the final progress. Shared headers use an opaque canvas or fade without backdrop blur. Rectangular handoffs keep paper and text on independent transform layers; review headings lift away and remaining tiles gather toward the leading card together before the overlay is removed. Review tiles keep one bottom border, with no extra shadow lip; completion tiles begin settling alongside the main card morph. Mixed quiz review leads with the actual first question, including reordered rounds; review handoffs settle in 420 ms with a separate uniformly scaled word. Meaning/audio content crossfades on that same paper without a second visible border; answers enter as one group after the review sheet clears, and unlock at 480 ms. Match/build questions enter as a group. All handoff layers are inert and removed on completion or cancellation. The DEV Quiz → review quiz fixture runs the real shell lifecycle with fake misses. Completion counters publish at most 20 updates per second. All Motion components inherit the system motion preference from `MotionConfig`. Review tone changes use a 260 ms native root snapshot crossfade, with one palette update; hidden tabs, reduced motion and unsupported browsers apply immediately. Overlapping review owners and skipped callbacks keep the latest tone.

Practice completion lives in `features/practice/SessionComplete`: an optional `headline` customizes the daily/practice finish while keeping the shared celebration. With misses, **Missed words (N)** (Hard words after a perfect quiz) opens `MissedWordsSheet`: the words with pinyin, meaning and sound, and the button that starts the replay. `SessionStats.trickyCardIds` carries Again/Hard words through the lesson quiz. The end action practices that subset without changing its SRS schedule; it is a finite optional pass. Safe UI checks: DEV → Daily review. Real sessions pass `celebrateStreak`: on the day's first finished session Continue hands over to `StreakMoment`, and `useStreakOnLeave` (`features/practice`) plays it when a practice, grammar, reading or lesson test window is closed that day (a rest day, `rests`, shows a moon; fire maths in `features/practice/streakFire.ts`; the once-a-day rule is `streakMomentDue` in `utils/srs/profileStats.ts`; what counts as a study day is `studyTimes` in `utils/srs/studyDays.ts`). Safe UI checks: DEV → UI Previews → Streak.

Sentence lookup uses `sentenceLookupService.ts` for authored meanings, course vocabulary, dictionary senses, word boundaries and recording selection. `useSentenceWordHover` shares hover/focus timing and cancels stale requests; grammar keeps its authored alignment and reader keeps sentence playback gestures. UI Previews includes a safe shared lookup sample with exercise text and grammar-table cells.
