# PGN Coach Viewer

A tiny static tool that plays an annotated PGN like a Game Review: a board, a clickable move list, and a coach who explains each move in a speech bubble and out loud.

PGNs are loaded and read in your browser only — nothing is uploaded or stored, and there are no accounts or API keys. Hosted as a static site on GitHub Pages.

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
- PGN comments are shown and spoken as written, labelled **PGN annotation** — they are the annotator's notes, not engine-verified truth. NAGs `!`, `?`, `!!`, `??`, `!?`, `?!` become annotator-mark badges; other NAG codes are ignored.
- Comments are spoken as written, so good annotations give real coaching. Moves without a comment get natural coach phrasing instead of notation-reader lines ("Okay, you played bishop takes f3. Keep following the thread." / "Okay, your opponent played knight to f3. Hmm."), shown as a "Quick note".
- **Your seat:** click **You: White** in the header to choose White, Black, or **Auto (username)**. Auto matches the username (case-insensitive, leading `@` ignored) against the PGN `White`/`Black` headers. An empty or unmatched username falls back to White and explains why in settings.
- **Personal coaching:** each move gets a "Your move" / "Opponent move" pill, and unannotated moves are spoken as "you played…" or "your opponent played…" based on your seat. Annotated PGN comments are still read verbatim. Side, username and voice choice are saved only in this browser's local storage.
- Mainline only; variations are ignored. Multi-game PGNs load the first game (with a notice).
- Custom start positions via `[SetUp "1"]` / `[FEN "..."]` are supported, including Black to move.
- Valid NAG-after-comment order (`{ comment } $n`) is normalized before parsing.
- A malformed PGN shows a readable error and leaves the current game untouched. An illegal move mid-game loads the moves before it and shows a warning banner.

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
- No variation browsing UI, arrows or annotations.
- No cloud/high-quality TTS, accounts, database or offline install.

## Credits and licenses

Third-party components: chess.js (BSD-2-Clause), @mliebelt/pgn-parser (Apache-2.0), cm-chessboard (MIT), cburnett `standard.svg` pieces (CC BY-SA 3.0), Fraunces font (SIL OFL 1.1).

Full notices: [public/THIRD_PARTY_NOTICES.md](public/THIRD_PARTY_NOTICES.md) (copied to `dist/` and served at `./THIRD_PARTY_NOTICES.md`, linked from the app footer).

## Project structure

- `index.html` — page shell and inline SVG assets.
- `src/` — `model.js` (PGN → plies, comments, badges), `coaches.js` (presets, narration, speech), `identity.js` (side/username matching), `board.js` (chessboard adapter), `sample.js` (sample game), `main.js` (UI wiring), `styles.css`.
- `tests/` — Node tests for model, coaches and identity.
- `public/` — board sprites and `THIRD_PARTY_NOTICES.md`, copied verbatim into `dist/`.
- `.github/workflows/deploy.yml` — GitHub Pages build and deploy.

## Docs

- [Design spec](docs/superpowers/specs/2026-12-15-pgn-coach-viewer-design.md)
- [Implementation plan](docs/superpowers/plans/2026-12-15-pgn-coach-viewer.md)
- Research notes: [tech spike](docs/research/tech-spike.md), [UI direction](docs/research/ui-direction.md), [existing open-source tools](docs/research/existing-open-source-tools.md), [GM/coach-perspective review](docs/research/gm-coach-feedback.md)
