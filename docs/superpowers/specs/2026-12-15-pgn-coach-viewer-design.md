# PGN Coach Viewer — Design

Date: 2026-12-15
Status: approved; revised after independent architecture critique (see `architecture-critique.md`).

## Intent

A tiny static single-page tool, hosted on **GitHub Pages**, that turns an **annotated PGN** into a Chess.com Game Review-style walkthrough: board on the left, a coach who explains each move in a speech bubble and out loud, and a clickable move list. The PGN's comments and NAGs are the script. PGNs are read in the browser only and never uploaded or stored. No engine, no LLM, no backend, no accounts, no secrets.

Why: existing open-source options are either heavy self-hosted apps that regenerate analysis (Patzer/Chesspirit), an agent workflow producing video (chess-postmortem-skills), or narrow PGN viewers without a coach. See `docs/research/existing-open-source-tools.md`.

## Dominant quality attributes

1. **Lightweight:** few files, three small runtime libraries, no framework; ~150 KB JS (~40 KB gzip) budget.
2. **Static portability:** the built `dist/` runs from any HTTPS static host path, specifically a GitHub Pages project URL `https://<owner>.github.io/<repo>/`; all runtime assets self-hosted; no root-absolute URLs, no client routing.
3. **Resilient interaction:** stepping and autoplay never race or hang; TTS failure degrades to timed reading with visible feedback; PGN errors leave the previous game untouched.

## Goals

- Load an annotated PGN by file picker, drag-drop, or pasted text (plus a bundled sample).
- Step back/forward through the mainline with buttons, arrow keys, and clicking moves.
- Show a board at the current position with last-move highlight and flip-board control.
- Show the current move's comment as the coach's speech bubble; speak it with browser TTS.
- Three original coach presets with distinct voice settings, accent, avatar, and fallback phrasing.
- Autoplay: advance when narration ends; stop at the end; use a reading delay if narration is unavailable, muted or fails.
- Works at desktop and phone widths, reduced-motion aware, keyboard accessible.
- Deploy automatically to GitHub Pages from `main`; usable from any browser/device at the public Pages URL.

## Non-goals (v1)

- Engine analysis, eval bars/scores, LLM-generated commentary, accounts, database, backend, API keys.
- Variation browsing UI, annotations/arrows/circles, puzzles, lessons, video export, PWA/offline install, custom domains.
- Cloud/high-quality TTS APIs or recorded audio.
- Copying Chess.com assets, names, or visual identity.

## Constraints

- Vite static build; vanilla ES modules, no UI framework. `vite.config.js` sets `base: './'`.
- Runtime libraries pinned: `@mliebelt/pgn-parser@1.5.0` (Apache-2.0), `chess.js@1.4.0` (BSD-2-Clause), `cm-chessboard@8.15.8` (MIT). Vite is the only dev tool; tests run on Node 24's built-in test runner.
- All URLs used at runtime are relative: Vite assets `./assets/...`, board runtime assets via `assetsUrl: './cm-chessboard/'`. No runtime CDN requests. Self-host Fraunces 600 woff2 + OFL license; no Google Fonts call.
- Copy only required cm-chessboard runtime files (`pieces/standard.svg`, `extensions/markers/markers.svg`) into `public/cm-chessboard/`. Never ship `staunty.svg` (CC BY-NC-SA). Ship `THIRD_PARTY_NOTICES.md` with required notices/licenses in repo and `dist/`.
- GitHub Pages deployment uses the official Actions flow on branch `main` (init repo with `git init -b main`): `checkout@v7`, `setup-node@v7` (Node 24), `npm ci`, `npm test`, `npm run build`, `configure-pages@v6`, `upload-pages-artifact@v5` (`path: dist`), `deploy-pages@v5` with `pages: write`, `id-token: write`, `contents: read` and environment `github-pages`. Trigger: push to `main` + `workflow_dispatch`. No SPA 404 fallback needed (single page, no routes).
- GitHub Pages sites are publicly reachable even when the repo is private; private-repo Pages requires a plan that allows it. Free plan = public repo. README documents **Settings → Pages → Build and deployment → Source: GitHub Actions**; PGNs are loaded client-side so no private game data belongs in the repo.
- PGN normalization at the trust boundary: before parsing, rewrite `{ comment } $n` to `$n { comment }` so valid NAG-after-comment PGNs load. Comments ending up empty after diagnostics removal become `null`. Mainline only; first game of a multi-game PGN loads. Untrusted text reaches DOM only via `textContent`/DOM APIs.
- Browser-only speech via `window.speechSynthesis`; speech starts only from a user gesture (click/key), never on page load.
  - `onend` = normal completion; `onerror` = failure, never quick-advance.
  - Failure (`speak()` returns false, speech error, missing API/voices) uses the fixed 1.8 s reading delay and shows a subdued "Voice unavailable — reading pace" note.
  - Autoplay has a maximum-wait watchdog (8 s) so a never-firing `onend` cannot hang it.
  - Resolve voice at speak time; refresh available voices on `voiceschanged` so hint matching improves once voices load.
  - Coach voices depend on voices installed on the device/browser.
- Sound state: single `soundOn` boolean (default `true`). Header toggle has fixed accessible name **"Coach audio"** and `aria-pressed` reflects `soundOn` (pressed = sound on). Replay unmutes and speaks the current line.
- Coach switch: re-render the current line through `buildNarration(ply, newCoach)` (or intro at start), then speak that exact displayed text; bubble and audio share one derivation.
- Start status derives side to move from `startFen` (e.g., "Starting position — Black to move" for custom FEN).
- Shortcuts: `←`/`→`, `Home`/`End`, `Space`, `S`, `F`. Ignore in inputs/textareas/selects/contenteditable; Space also ignored on buttons/links; ignore all when Ctrl, Cmd or Alt is held.

## Approaches considered

1. Fork Patzer/Chesspirit — rejected: Docker, DB, Stockfish, LLM, re-analyzes instead of reading annotations.
2. Embed `@mliebelt/pgn-viewer` — rejected: GPL-3, ~4.8 MB, document-style UI, no coach rail/audio.
3. Thin custom UI on pgn-parser + chess.js + cm-chessboard + speechSynthesis — picked: permissive licenses, small, full control over the Game Review feel.

## Design

### Layout

- **Top bar:** wordmark, game meta (players/result), Open PGN, Paste, Sample, coach picker, Flip.
- **Main (desktop, max 1180px):** left board column (up to 560px) + transport/status; right 360px rail with coach card on top and scrollable move list below.
- **Empty state:** dashed drop zone over dimmed starting board with Choose PGN / Paste PGN / Try sample.
- **Mobile (≤760px):** single column board → coach → moves; header wraps; transport sticky at viewport bottom.
- **Paste dialog:** native `<dialog>` with textarea, inline error, Load/Cancel. File/drop errors show a dismissible banner under the header without disturbing the current game.

### Coach card

- **Current direction (redesign): "Night Studio"** — a late-night chess broadcast studio: deep ink-navy dot-grid room with coach-tinted ambient glow, brass/gold play & brand accents, sticky glass header, framed sage/ivory `cm-chessboard` with gold last-move highlight, editorial Fraunces headings; dark glass dialogs; coach-switch retints `--coach-accent`/`--coach-rgb` across page, board frame, card borders and bubbles. Supersedes the earlier warm paper "review desk" direction in `docs/research/ui-direction.md`. Motion: entrance stagger, bubble text swap, portrait pop, speaking on-air ring/equalizer, last-move pop, dialog transitions, all disabled under `prefers-reduced-motion`.
- Header: circular illustrated inline-SVG coach bust (64px+), coach name, title, NAG mood pill, "Coach audio" toggle, speaking indicator. Body: speech bubble with current move label + badge, narration text, note-kind ("PGN annotation" / "Quick note" / "Game intro" / "Variation" / "Challenge"), save-to-journal, Replay button.
- On every ply change the bubble updates and the coach speaks automatically when `soundOn`. Autoplay advances after `onend` (250 ms pause); on mute or speech failure it waits the 1.8 s reading delay; watchdog 8 s.
- Spoken text = cleaned PGN comment as written (`PGN annotation`), so annotations carry the real coaching. If a move has no comment, `buildNarration` uses natural coach phrasing instead of notation-reader lines: Mara leads with `"Okay, "`, Ilya with `"Now, "`, Bruno starts directly (`"Bishop takes f3, check."`), followed by the coach's quip for the badge tone (`Quick note`). Never `"Move N, Side: ..."`. Bubble is never empty.
- Three original personas: **Mara** (patient club coach, jade accent, rate .95/pitch 1.0), **Bruno** (blunt blitz veteran, ember accent, 1.08/.85), **Ilya** (dry endgame professor, iris accent, .88/.9). Avatars are bespoke inline-SVG illustrated busts: Mara (curly hair, gold headband, earrings, star pin), Bruno (flat cap, grey beard, sherpa collar, lightning bolt), Ilya (white hair, gold spectacles, moustache/goatee, burgundy bow tie); each has a mood-tinted halo, blink idle, and speaking on-air ring — no external image assets.
- NAG badges: `$3` → `!!` Brilliant (`#0F766E`), `$1` → `!` Good (`#15803D`), `$5` → `!?` Interesting (`#B7791F`, darken if contrast <4.5:1), `$6` → `?!` Inaccuracy (`#C2410C`), `$2` → `?` Mistake (`#B45309`), `$4` → `??` Blunder (`#B91C1C`). Mood: Delighted / Pleased / "…interesting" / "Careful." / "Hmm." / "Ouch." / Following along.

### Controls

- First / previous / play-pause / next / last buttons beneath the board (44px targets, disabled at ends), status line under them (`Move 12… Nf3 — Black to move`).
- Autoplay: starts from current ply; stops when it reaches the last ply; pressing play at the last ply restarts from the first move. A monotonic run token invalidates every pending timer/speech callback on pause, manual seek, coach change or sound toggle. Manual stepping pauses autoplay.
- Move list: numbered score-sheet table with White/Black SAN, badge after SAN, current move triple-marked (fill + 3px spruce bar + bold), visited ink, future muted; click jumps; active item scrolls into view.

### PGN model (`src/model.js`)

`buildGames(pgnText)` returns `Game[]` or throws. Normalizes NAG-after-comment form first, calls `parseGames`, analyzes every game's mainline with chess.js, ignores variations.
Each `Game`: `{ index, headers, startFen, gameComment, plies, hasVariations, errors }`.
Each `Ply`: `{ ply (1-based), moveNumber, color, san, from, to, fen, comment, badge }`; `badge = { code, symbol, label, tone } | null`.
Header values normalized to strings. Diagnostics-only comments become `null`; `[%...]` leftovers stripped. Illegal SAN stops that game's plies and records `errors[0]`; malformed PGN throws a formatted line/column error.

### Coach presets (`src/coaches.js`)

Exports `COACHES`, `speakSan(san)`, `buildNarration(ply, coach)`, `resolveVoice(coach, voices)`, `speak(text, coach, { onEnd, onError })`, `stopSpeaking()`. `speak` returns false when the API is missing/throws; `onend` calls `onEnd`; `onerror` calls `onError`; each callback fires once. Voice resolution prefers English voices, then coach hints by name substring, then first available, else default.

### Files

- `index.html` — semantic shell, inline SVG avatars/icons/favicon.
- `src/model.js` — PGN normalization/parsing, comments, NAG badges, FEN replay, error formatting.
- `src/coaches.js` — presets, SAN-to-speech, fallback narration, voice resolution, speech wrapper.
- `src/board.js` — cm-chessboard adapter (`createBoard`, `show`, `flip`).
- `src/sample.js` - original annotated Opera Game sample (33 plies, all 6 badge tones, variation, uncommented moves).
- `src/main.js` — state, loader/paste/drop, rendering, navigation, speech, autoplay, keyboard.
- `src/styles.css` — tokens, layout, components, cm overrides, reduced motion.
- `src/assets/fonts/` — Fraunces 600 latin woff2 + `OFL.txt`.
- `public/cm-chessboard/` — only `pieces/standard.svg` and `extensions/markers/markers.svg`.
- `tests/model.test.js`, `tests/coaches.test.js` — Node tests.
- `.github/workflows/deploy.yml` — Pages build + deploy workflow.
- `THIRD_PARTY_NOTICES.md`, `README.md` — notices, run/deploy/use docs.
- `package.json`, `vite.config.js` — scripts, exact pinned versions, `base: './'`.

## Deployment

1. Repo on GitHub, default branch `main`, Pages source set to **GitHub Actions**.
2. Every push to `main` (or manual run) tests, builds `dist/`, uploads the Pages artifact and deploys.
3. Public URL: `https://<owner>.github.io/<repo>/`; works for any repo name and also root/custom-domain hosting because all paths are relative.
4. Verification: serve `dist/` locally under `/pgn-coach/` and confirm every asset/sprite request resolves there; after deploy, open the Pages URL on desktop and a real phone browser and exercise load/sample, stepping, flip, coach switch, autoplay, and paste error.

## Post-v1 additions (no-AI personalization)

- **Your seat:** header chip opens a "Coach settings" dialog. Side mode `w` / `b` / `auto`; in `auto`, a saved Chess.com/Lichess username (case-insensitive, leading `@` ignored) is matched against PGN `White`/`Black` headers. Empty or unmatched usernames fall back to White; the dialog preview explains which rule applied. Persisted in `localStorage` (`pgnCoach.settings.v1`); no backend needed.
- **Coach voice:** dialog lets the user pick any installed system voice (stored as `voiceURI`/name) or Automatic. A picked voice overrides each coach's voice hints while keeping per-coach rate/pitch; "Test voice" previews it. No cloud TTS or API keys.
- **Personal narration:** each ply shows a "Your move" / "Opponent move" pill; unannotated fallback narration uses `you played…` vs `your opponent played…` according to the resolved seat. Annotated PGN comments remain verbatim (no AI rewriting).
- **Files:** `src/identity.js` (`normalizeUsername`, `resolveIdentity`), `tests/identity.test.js`; dialog markup/styles in `index.html`, `src/main.js`, `src/styles.css`; `resolveVoice`/`speak`/`buildNarration` in `src/coaches.js` accept preferred voice and `{ userSide }`.

## Post-v1 review tools (no-AI, no audio changes)

- **Model:** each ply gains `fenBefore` (FEN before the move) and `variations` (first-level PGN variations rebuilt from the branch FEN with SAN, comments, badges; nested variations ignored). `isKeyMoment(ply)` = annotator badge tone in `blunder | mistake | inaccuracy | brilliant`. `tests/model.test.js` covers both.
- **Review queue + filters:** `All` / `Key` (key moments) / `My moves` tabs in the moves card; `state.queue` drives move-list rendering, previous/next, first/last, End, Play autoplay, and counts on tabs. Empty filters show a clear message and disable transport.
- **Challenge mode:** `#challenge-toggle` (persisted). Navigating/autoplaying onto an ungraded key moment pauses and shows `ply.fenBefore` with the move label, badge, comment and blurred move list hidden; prompt asks the user to predict. `Reveal move` / Next / Play reveals via `fenAfter`; self-grade **Got it / Missed it** stored in `state.grades` for the session and shown as "Predictions spotted: X of Y" in the summary. Revealing speaks the line like a normal step; entering the prompt never speaks or leaks the answer.
- **Annotated alternatives:** coach-card panel lists variation chips at the current mainline ply (`3… exd4`). Clicking enters variation mode (board/speech/status show `Alt …`; Back to main line returns). Prev/Next step the variation; Play disabled; autoplay pauses; mainline move buttons exit variation. Nested variations are not played.
- **Game summary:** counts annotator marks (`?? ? ?! !!`) for the resolved user side vs opponent; disclaimer "Based on PGN annotator marks — not engine analysis." Updates on load and identity switch.
- **Blunder journal (`src/journal.js`, localStorage `pgnCoach.journal.v1`):** `Save to journal` / `Edit journal entry` per mainline ply opens a dialog with error tag, better idea and rule; entry stores FEN before, annotator note, move, side. Journal manager lists due entries (spaced 1/3/7/14/30 days; Got it advances stage, Missed it resets to +1 day) and all entries with Delete, plus Markdown export (`chess-blunder-journal.md`). `tests/journal.test.js` covers scheduling/export.
- **Preferences:** `pgnCoach.settings.v1` now also persists `challenge` and `soundOn`; muting survives reloads. Defaults remain challenge off, sound on for new users.
- **Saved game:** `pgnCoach.savedGame.v1` stores `{ pgn, current }` on every render after a successful load; boot restores the last PGN at its saved move (silently falling back to the empty state if corrupt). Loading another PGN replaces it. Coach settings → Forget saved PGN removes the stored copy and disables re-saving for the current game until another PGN is loaded.

## What is left to the builder

Exact parser AST/cm-chessboard APIs are pinned in `docs/research/tech-spike.md`; visual tokens/personas/layout in `docs/research/ui-direction.md`; step-by-step tasks in `docs/superpowers/plans/2026-12-15-pgn-coach-viewer.md`.
