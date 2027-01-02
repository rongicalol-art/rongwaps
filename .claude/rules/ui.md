---
paths:
  - "src/screens/**"
  - "src/lib/widgets/**"
  - "src/features/**"
  - "src/app/**"
  - "src/index.css"
  - "src/data/designTokens.ts"
---
# UI code rules

How the look is built. The look itself (taste, motion, pictures) is `.claude/OWNER_PREFERENCES.md`: read it before design work. Token values: `docs/DESIGN_TOKENS.md`. Widget catalog: `docs/WIDGETS.md` (add a row when you add a shared widget).

## Text
- Write interface text in English, as plain JSX text or a literal prop. It is shown in Indonesian and Vietnamese by itself, once it is in both `src/data/interface/id.json` and `vi.json`; `npm test` lists what is missing. How to write a key, and when to use `say()` or `translate="no"`: `content/help/README.md`.
- Build a sentence whole ("{count} words left" in one element), never from words glued together, because the other languages order them differently. Leave room: Indonesian and Vietnamese run about a third longer.

- A reading is never printed as stored (`{card.pinyin}`): the learner may read zhuyin. Use `Reading` and its relatives (`docs/WIDGETS.md`); a test fails otherwise. Answers are compared in the stored pinyin.

## Components and tokens
- Shared widgets first: `ActionButton`, `IconActionButton`, `SegmentedControl`, `KeyChip` (key hints), `AppIcon` (Phosphor only; `PlayfulNavIcon` for navigation and modes), `CountryFlag` (no flag emoji). One dominant primary action per surface.
- Colour only through tokens (`ui-*`, `brand-*`, `feedback-*`; text on fills: `brand-on-primary`, `ui-on-solid`, `ui-on-inverse`), because literals don't follow dark mode. A test rejects hex, `text-white` and `bg-white`; Tailwind palette classes (`bg-amber-500`) slip past it, so watch for them. A new token is defined in both the light and dark blocks of `src/index.css` (`docs/DESIGN_TOKENS.md` §5a).
- Fonts: `font-sans` for UI, `font-chinese` for Chinese glyphs, so the learner's chosen font applies. No hardcoded families. Chinese text also carries `lang` (`useChineseLang()`; widgets use `zh-Hant`), so screen readers use a Chinese voice.
- Use the spacing and radius scale. Arbitrary pixel values are for component geometry no token covers (card heights, tile sizes), not for colour, type or radius. Focus via `.focus-ring` / `.focus-ring-inline`.
- Tactile depth is for primary and direct actions: a stationary base layer plus a moving front surface. Mutating `border-b` on active, or translating the whole container, makes neighbours jump. No tactile button inside a tactile container, no depth on plain page sections. Buttons use `ActionButton`; any other pressable tile or chip uses the `tactile` utility (`src/index.css`), whose edge and press are paint only. A test fails on any press variant that changes border width, margin, padding or size.
- Shared widgets own no fetching and no global state; feature components may use hooks and services.

## Motion
- Tailwind v4 `translate-*` classes set the CSS `translate` property. Animating `transform` translate on the same element adds both offsets, so things drift off-centre and sweeps stop halfway. Animate the property the class sets, or keep translate classes off animated elements.
- Easing and timing come from `EASE_OUT` and `SETTLE_EASE` in `src/screens/flashcard/flashcardMotion.ts` (press about 180ms, settles 400-650ms). Prefer WAAPI, transform and opacity over anything that reflows layout.

## Layout
- `LayoutShell` root is the only owner of the workspace tone (`bg-ui-canvas`; `bg-ui-practice-canvas` for practice). Route containers, headers and screens stay transparent.
- Anything that takes over the workspace is a `WorkspaceWindow` (or `.workspace-window` for edge-pinned bars): it paints its own tone and pads by the sidebar, so the nav stays visible on desktop and tablet. Don't hand-roll the offset. Details opened over a window fill it. Loading = `LoadingScreen` inside the window on the matching tone. Mobile may use the full viewport, with a closable drawer and the compact `MainHeader`.
- Shell `main` is the single screen scroller; bounded overlays manage their own scrolling.
- Top-level workspace headers use the canonical sticky fade (`StickyWorkspaceHeader`): `sticky top-0 z-40 bg-gradient-to-b from-ui-canvas from-85% to-transparent`, solid behind the title row and back button so scrolled text never shows through them, fading only along the bottom edge. They span edge to edge (`maxWidth="none"`), back/close far left, utilities far right, `px-4 sm:px-6 lg:px-10`; only content below is width-constrained.
- Multi-tab dialogs and settings: segmented tabs in the header bar, stable height with internal scroll, so switching tabs doesn't shift the layout.
- Room for the practice result bar is measured, never a fixed bottom padding: `BarRoom` and `useBarCover` (`src/features/practice`). A guessed padding covered the answers in a phone browser with its toolbars showing.
- A change to the shared practice header is checked across flashcards, quiz, listening and writing together.
