# PGN Coach Viewer

A tiny static tool that plays an annotated PGN like a Game Review: a board, a clickable move list, and a coach who explains each move in a speech bubble and out loud.

**Night Studio design:** dark ink-navy broadcast desk, brass/gold controls, sage-and-ivory board, bespoke illustrated SVG coach portraits (Mara, Bruno, Ilya) with coach-tinted accents, and CSS/WAAPI motion that respects `prefers-reduced-motion`.

PGNs are read in your browser only — nothing is uploaded, and there are no accounts or API keys. The last game you load (and the move you were on) is saved in this browser's local storage so you can pick it up when you return; use **Coach settings → Forget saved PGN** to remove it. Hosted as a static site on GitHub Pages.

## Live site

**https://aradhyas8.github.io/pgn-coach-viewer/**

Open it on desktop or phone — no install. PGNs you load stay in your browser. Every push to `main` runs `.github/workflows/deploy.yml` (`npm ci`, `npm test`, `npm run build`, upload `dist/`, deploy to the `github-pages` environment). No secrets are needed.

To host your own copy: create a **public** GitHub repo (free plan; Pages sites are publicly reachable even from private repos, and private-repo Pages needs a paid plan that allows it), push to `main`, then set **Settings → Pages → Build and deployment → Source: GitHub Actions** and run **Deploy to GitHub Pages** (or push again).

## Local dev

Requires Node 24+.

```sh
npm install
npm run dev      # Vite dev server
npm test         # Node built-in test runner
npm run build    # builds dist/
npm run preview  # serves the built dist/
```

Don't open `dist/index.html` via `file://` — ES modules and board sprite loading need HTTP/HTTPS. Use `npm run preview` or the Pages URL.

## Using the app

- Load a PGN via **Open PGN** (file picker), drag-and-drop, **Paste**, or try the bundled **Sample**.
- **Saved game:** the last loaded PGN and your current move are stored in `localStorage` (`pgnCoach.savedGame.v1`) and restored on your next visit. Loading another game replaces it; **Coach settings → Forget saved PGN** removes the saved copy (the currently open game stays on screen until you reload or load another).
- PGN comments are shown and spoken as written, labelled **PGN annotation** — they are the annotator's notes, not engine-verified truth. NAGs `!`, `?`, `!!`, `??`, `!?`, `?!` become annotator-mark badges; other NAG codes are ignored.
- Comments are spoken as written, so good annotations give real coaching. Moves without a comment get natural coach phrasing instead of notation-reader lines ("Okay, you played bishop takes f3. Keep following the thread." / "Okay, your opponent played knight to f3. Hmm."), shown as a "Quick note".
- **Your seat:** click **You: White** in the header to choose White, Black, or **Auto (username)**. Auto matches the username (case-insensitive, leading `@` ignored) against the PGN `White`/`Black` headers. An empty or unmatched username falls back to White and explains why in settings.
- **Personal coaching:** each move gets a "Your move" / "Opponent move" pill, and unannotated moves are spoken as "you played…" or "your opponent played…" based on your seat. Annotated PGN comments are still read verbatim. Side, username and voice choice are saved only in this browser's local storage.
- Mainline score sheet; annotated first-level variations are playable from the alternatives chips. Multi-game PGNs load the first playable game (with a notice).
- Custom start positions via `[SetUp "1"]` / `[FEN "..."]` are supported, including Black to move.
- Valid NAG-after-comment order (`{ comment } $n`) is normalized before parsing.
- A malformed PGN shows a readable error and leaves the current game untouched. An illegal move mid-game loads the moves before it and shows a warning banner.
- **Review filters:** `All`, `Key` (moves marked `??`, `?`, `?!`, `!!`) and `My moves`. Stepping and autoplay follow the active filter.
- **Challenge me:** pause before each ungraded key moment on the position before the move, ask what you'd play, then **Reveal move** and self-grade **Got it / Missed it**. Move list is blurred until reveal.
- **Annotated alternatives:** when the PGN includes variations at the current move, chips like `3… exd4` let you step through them and return with **Back to main line**. Nested variations inside alternatives are ignored.
- **Review summary:** your side vs opponent counts for annotator marks, plus prediction self-grades; based on PGN marks, never invented accuracy or engine ratings.
- **Blunder journal:** **Save to journal** on any move stores FEN-before, annotator note, error tag, better idea and a rule in `localStorage`. Review due entries at 1/3/7/14/30 days, mark Got it/Missed it, delete entries, or export Markdown.

### Keyboard shortcuts

| Key | Action |
|---|---|
| `←` / `→` | Previous / next move |
| `Home` / `End` | Start / last move |
| `Space` | Play / pause review |
| `S` | Replay current line |
| `F` | Flip board |

Shortcuts are ignored in text fields (inputs, textareas, selects, contenteditable) and when Ctrl, Cmd or Alt is held; Space is also ignored on focused buttons and links.

### Coaches and voice

- Three coaches: **Mara** (patient club coach), **Bruno** (blunt blitz veteran), **Ilya** (dry endgame professor).
- Speech uses the browser's built-in speech synthesis; voices and quality depend on the device/browser (best on desktop Chrome/Edge/Safari with system voices; mobile may need a tap to start audio).
- **Coach voice:** in the same settings dialog, pick any installed system voice (or leave Automatic for each coach's preferred voice). Your pick applies to every coach while each keeps their own pace and pitch; **Test voice** previews it. Side, username and voice choice are saved only in this browser's local storage.
- If no voice is available or speech fails, the app shows "Voice unavailable — reading pace" and autoplays at a fixed reading pace. Speech only starts from a user action, never on page load.
- No API keys, no cloud TTS. Don't commit private PGNs to the repo — load them in the browser.

## Limits (v1)

- No engine, evaluation, or LLM commentary — the PGN's own annotations are the script.
- No nested-variation editor, arrows or annotations; only first-level PGN variations play.
- No cloud/high-quality TTS, accounts, database or offline install.

## Credits and licenses

Third-party components: chess.js (BSD-2-Clause), @mliebelt/pgn-parser (Apache-2.0), cm-chessboard (MIT), cburnett `standard.svg` pieces (CC BY-SA 3.0), Fraunces font (SIL OFL 1.1).

Full notices: [public/THIRD_PARTY_NOTICES.md](public/THIRD_PARTY_NOTICES.md) (copied to `dist/` and served at `./THIRD_PARTY_NOTICES.md`, linked from the app footer).

## Project structure

- `index.html` — page shell and inline SVG assets.
- `src/` — `model.js` (PGN → plies, `fenBefore`, variations, comments, badges, key moments), `coaches.js` (presets, narration, speech), `identity.js` (side/username matching), `journal.js` (blunder-journal scheduling + Markdown), `board.js` (chessboard adapter), `sample.js` (sample game), `main.js` (UI wiring), `styles.css`.
- `tests/` — Node tests for model, coaches, identity and journal.
- `public/` — board sprites and `THIRD_PARTY_NOTICES.md`, copied verbatim into `dist/`.
- `.github/workflows/deploy.yml` — GitHub Pages build and deploy.

## Docs

- [Design spec](docs/superpowers/specs/2026-12-15-pgn-coach-viewer-design.md)
- [Implementation plan](docs/superpowers/plans/2026-12-15-pgn-coach-viewer.md)
- Research notes: [tech spike](docs/research/tech-spike.md), [UI direction](docs/research/ui-direction.md), [existing open-source tools](docs/research/existing-open-source-tools.md), [GM/coach-perspective review](docs/research/gm-coach-feedback.md)
