# PGN Coach Viewer Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A tiny static page that plays an annotated PGN like a Game Review: board, clickable move list, speaking coach bubble, 3 coaches, prev/next/autoplay — automatically deployed to GitHub Pages and usable from any browser/device.

**Architecture:** Vanilla ES modules bundled by Vite with relative asset URLs so `dist/` runs at `https://<owner>.github.io/<repo>/`. `src/model.js` turns PGN text into mainline plies (FEN, comment, badge); `src/coaches.js` owns presets, narration and speech; `src/board.js` wraps cm-chessboard; `src/main.js` wires DOM, navigation, TTS and autoplay. `.github/workflows/deploy.yml` tests, builds and deploys `dist/` with official GitHub Pages actions.

**Tech Stack:** Vite 8.4.3, `@mliebelt/pgn-parser@1.5.0`, `chess.js@1.4.0`, `cm-chessboard@8.15.8`, browser `speechSynthesis`, Node 24 built-in test runner, GitHub Actions Pages (`checkout@v7`, `setup-node@v7`, `configure-pages@v6`, `upload-pages-artifact@v5`, `deploy-pages@v5`).

**Spec:** `docs/superpowers/specs/2026-12-15-pgn-coach-viewer-design.md` (revised per `architecture-critique.md`)

## Global Constraints

- No backend, engine, LLM, framework, CSS library, analytics or API keys. Runtime deps exactly the three pinned packages above; dev deps only `vite@8.4.3`.
- Static build (`vite.config.js`: `base: './'`), **every runtime URL relative** (Vite emits `./assets/...`; board uses `assetsUrl: './cm-chessboard/'`). No root-absolute `/assets` or `/cm-chessboard` URLs, no runtime CDN requests, no client-side routes. Site must work at `https://<owner>.github.io/<repo>/`.
- Self-hosted assets only: copy only `cm-chessboard/assets/pieces/standard.svg` and `cm-chessboard/assets/extensions/markers/markers.svg` to `public/cm-chessboard/` (never copy `staunty.svg` or unused scss/maps/css into `public/`). Font is self-hosted Fraunces 600 woff2 + OFL. Keep license texts in `public/THIRD_PARTY_NOTICES.md` (copied into `dist/`).
- Hosting: repo default branch `main` (`git init -b main`); GitHub Pages source = GitHub Actions; push to `main` runs tests + build + upload `dist/` + deploy. Pages sites are publicly reachable even from private repos; private-repo Pages needs a plan that allows it, so public repo is the free path. No private PGNs in the repo (PGNs stay in the browser).
- Mainline only; load the first game of a multi-game PGN. Comments/NAGs are the script; missing comments use coach fallback lines.
- Before parsing, normalize NAG-after-comment PGNs: rewrite `{ comment } $n` → `$n { comment }` (repeat for multiple `$n`). Diagnostics-only comments become `null`.
- Untrusted PGN text: all comments, headers, SAN and symbols reach the DOM via `textContent`/DOM APIs, never `innerHTML`.
- TTS: speech only from a user gesture, never on page load. `speak(text, coach, { onEnd, onError })` resolves voices fresh at speak time from `speechSynthesis.getVoices()`; returns `false` when API/utterance/voices are unavailable or `speak` throws. `onend` → completion; `onerror` → error, never quick-advance. `main.js` listens for `voiceschanged` to re-check availability. On missing/error, autoplay uses the fixed 1.8 s reading delay and shows the `#voice-note` text `Voice unavailable — reading pace`; normal completion advances after 250 ms. Autoplay arms an 8 s watchdog per ply so a missing `onend` cannot hang; watchdog triggers the error path once. Every callback checks the current `runId` and `autoplaying`.
- Sound state is one boolean `soundOn` (default `true`). `#sound-toggle` has fixed accessible name `Coach audio` and `aria-pressed` equal to `String(soundOn)`; toggling pauses autoplay; turning sound on speaks the currently displayed line. Replay unmutes and speaks the displayed line.
- Coach switch pauses autoplay, updates coach UI, re-renders the current bubble from `buildNarration(ply, newCoach)` (or intro at start), then speaks that exact displayed text. Bubble and audio always share one derivation.
- Start status derives side to move from `startFen` (`Starting position — Black to move` for a black-to-move FEN); never hardcoded White.
- UI tokens (from `docs/research/ui-direction.md`): paper `#F7F3EC`, surface `#FFFFFF`, surface-2 `#EFE9DD`, ink `#1C1917`, muted `#6B6459`, line `#E2D9C8`, spruce `#23483E`, board `#EAD9B8`/`#9C6B4F`, last-move `#E9C46A` at 55%. Badge colors: brilliant `#0F766E`, good `#15803D`, interesting `#B7791F` (darken e.g. `#8A5A12` if white text fails 4.5:1), inaccuracy `#C2410C`, mistake `#B45309`, blunder `#B91C1C`. One shadow, flat colors, no gradients.
- Layout: max-width 1180px, 24px page padding; desktop grid `minmax(0, 560px) 360px`, gap 24px; ≤760px single column with 16px padding and sticky bottom transport. Focus ring 3px spruce, 2px offset. Respect `prefers-reduced-motion`.
- Coaches: Mara (spruce `#1F6B5A`, rate .95, pitch 1.0), Bruno (rust `#B45309`, 1.08, .85), Ilya (slate `#334155`, .88, .9).
- Accessible names on icon-only buttons; shortcuts ignored inside inputs/textareas/selects/contenteditable; Space ignored on buttons/links; all shortcuts ignored when `ctrlKey`, `metaKey` or `altKey` is held.
- Commit after every task. Initialize git with `git init -b main` if needed.

## Review Focus

1. Comments containing `<script>`, `<img onerror=...>`, quotes or emoji must render literally and never execute (browser check, Task 5).
2. Diagnostics-only comments and valid NAG-after-comment PGNs (`1. e4 {King pawn} $1 e5`) must parse to the right comment/badge or `null` + fallback, never an empty bubble or parse failure (Task 1, Task 2 tests).
3. Cancelled speech, rapid manual stepping, `onerror`, missing voices, or a never-firing `onend` must never make autoplay sprint, double-advance, hang, or override the user's position (Task 2 speech-return test, Task 4 behavior, Task 5 browser checks).
4. Custom-FEN PGNs (black to move, fullmove 42) must produce correct first move number, color and start status (Task 1 test, Task 4 behavior).
5. Multi-game, illegal-move and malformed PGNs: first game loads with notice, illegal tail truncates with warning, malformed input shows a readable error and leaves the previous game untouched (Task 1 tests, Task 4/5 browser checks); Pages subpath hosting must load every asset from `/<repo>/` (Task 6 check).

---

### Task 1: Project scaffold + PGN model

**Files:**
- Create: `package.json`, `vite.config.js`, `.gitignore`, `src/model.js`, `tests/model.test.js`

**Interfaces:**
- Produces `buildGames(pgn: string): Game[]` and `formatPgnError(error: unknown): string` from `src/model.js`.
- `Game = { index, headers: Record<string,string>, startFen: string, gameComment: string|null, plies: Ply[], hasVariations: boolean, errors: {ply:number, san:string, message:string}[] }`.
- `Ply = { ply: number /* 1-based */, moveNumber: number, color: 'w'|'b', san: string, from: string, to: string, fen: string, comment: string|null, badge: { code, symbol, label, tone }|null }`.
- Badge map: `$3 → {symbol:'!!', label:'Brilliant', tone:'brilliant'}`, `$1 → !/Good/good`, `$5 → !?/Interesting/interesting`, `$6 → ?!/Inaccuracy/inaccuracy`, `$2 → ?/Mistake/mistake`, `$4 → ??/Blunder/blunder`. Pick first match in priority order `$4,$2,$6,$5,$3,$1`; ignore other NAG codes.

- [ ] **Step 1: Scaffold and install**

Create `.gitignore` (`node_modules/`, `dist/`, `.DS_Store`, `*.local`), `vite.config.js` (`import { defineConfig } from 'vite'; export default defineConfig({ base: './' })`), and `package.json`:

```json
{
  "name": "pgn-coach-viewer",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "vite build",
    "preview": "vite preview",
    "test": "node --test tests/"
  },
  "dependencies": {
    "@mliebelt/pgn-parser": "1.5.0",
    "chess.js": "1.4.0",
    "cm-chessboard": "8.15.8"
  },
  "devDependencies": { "vite": "8.4.3" }
}
```

Run: `npm install` (expect 0 vulnerabilities/errors). If not already a repo, run `git init -b main` (the Pages workflow triggers on `main`).

- [ ] **Step 2: Write failing model tests**

Create `tests/model.test.js`:

```js
import test from 'node:test'
import assert from 'node:assert/strict'
import { Chess } from 'chess.js'
import { buildGames, formatPgnError } from '../src/model.js'

const ANNOTATED = `[Event "Test"]
[White "Alice"]
[Black "Bob"]
[Result "1-0"]
[WhiteElo "1500"]

{Opening comment before move 1.} 1. e4 $1 {King's pawn.} e5 {Symmetric reply.} 2. Nf3 $2 (2. f4?! {King's Gambit.} exf4 $4) 2... Nc6 $4 3. Bb5 {The Ruy Lopez. [%eval 0.3]} a6 4. Ba4 Nf6 5. O-O Be7 6. Re1 b5 7. Bb3 d6 8. c3 O-O 9. h3 Nb8 10. d4 Nbd7 11. Nbd2 {Main line.} 1-0

[Event "Second"]
[White "Carol"]
[Black "Dan"]
[Result "*"]

1. d4 d5 2. c4 *`

test('builds mainline plies with comments, badges and FENs', () => {
  const [game] = buildGames(ANNOTATED)
  assert.equal(game.headers.Event, 'Test')
  assert.equal(game.headers.WhiteElo, '1500')
  assert.equal(game.gameComment, 'Opening comment before move 1.')
  assert.equal(game.hasVariations, true)
  assert.equal(game.plies.length, 21)
  assert.equal(game.plies[0].ply, 1)
  assert.equal(game.plies[0].san, 'e4')
  assert.equal(game.plies[0].comment, "King's pawn.")
  assert.deepEqual(game.plies[0].badge, { code: '$1', symbol: '!', label: 'Good', tone: 'good' })
  assert.equal(game.plies[3].badge.symbol, '??')
  assert.equal(game.plies[4].comment, 'The Ruy Lopez.')
  assert.equal(game.plies[4].badge, null)
  assert.equal(game.plies.some((p) => p.san === 'f4'), false)
  const expected = new Chess(); expected.move('e4'); expected.move('e5')
  assert.equal(game.plies[1].fen, expected.fen())
  assert.equal(game.plies[1].moveNumber, 1)
  assert.equal(game.plies[2].moveNumber, 2)
})

test('diagnostics-only comments become null', () => {
  const [game] = buildGames('1. e4 { [%eval 0.3] [%clk 0:03:00] } e5')
  assert.equal(game.plies[0].comment, null)
  assert.equal(game.plies[0].badge, null)
})

test('normalizes NAG-after-comment form before parsing', () => {
  const [game] = buildGames('1. e4 {King pawn} $1 e5 {Symmetric} $4 2. Nf3 {Knight out} $5 $1 Nc6')
  assert.equal(game.plies.length, 4)
  assert.equal(game.plies[0].comment, 'King pawn')
  assert.equal(game.plies[0].badge.symbol, '!')
  assert.equal(game.plies[1].comment, 'Symmetric')
  assert.equal(game.plies[1].badge.symbol, '??')
  assert.equal(game.plies[2].comment, 'Knight out')
  assert.equal(game.plies[2].badge.symbol, '!?') // priority $4,$2,$6,$5,$3,$1
  // A $n inside prose must not be rewritten as a NAG.
  const [prose] = buildGames('1. e4 {Costs $5 in the notes.} e5 $1 {Fine.}')
  assert.equal(prose.plies[0].comment, 'Costs $5 in the notes.')
  assert.equal(prose.plies[1].badge.symbol, '!')
  assert.equal(prose.plies[1].comment, 'Fine.')
})

test('multi-game PGN returns every game; later game has no variations', () => {
  const games = buildGames(ANNOTATED)
  assert.equal(games.length, 2)
  assert.equal(games[1].headers.Event, 'Second')
  assert.equal(games[1].plies.length, 3)
  assert.equal(games[1].hasVariations, false)
})

test('custom FEN start keeps black-to-move numbering', () => {
  const [game] = buildGames('[SetUp "1"]\n[FEN "7k/8/8/8/8/8/4K3/8 b - - 0 42"]\n\n42... Kg8 43. Kf2')
  assert.equal(game.startFen, '7k/8/8/8/8/8/4K3/8 b - - 0 42')
  assert.equal(game.plies[0].moveNumber, 42)
  assert.equal(game.plies[0].color, 'b')
  assert.equal(game.plies[1].moveNumber, 43)
  assert.equal(game.plies[1].color, 'w')
})

test('illegal SAN truncates and records an error', () => {
  const [game] = buildGames('1. e4 e5 2. Ke3 Nc6')
  assert.equal(game.plies.length, 2)
  assert.equal(game.errors.length, 1)
  assert.equal(game.errors[0].san, 'Ke3')
  assert.equal(game.errors[0].ply, 3)
})

test('malformed PGN throws and formats a readable line/column error', () => {
  let error
  try { buildGames('[White "A"]\n\n1. e4 {unterminated') } catch (e) { error = e }
  assert.ok(error)
  assert.match(formatPgnError(error), /line \d+, column \d+/i)
  assert.match(formatPgnError(new Error('No moves found in PGN.')), /No moves found/)
})
```

- [ ] **Step 3: Run tests and confirm failure**

Run: `npm test`
Expected: FAIL because `src/model.js` does not exist.

- [ ] **Step 4: Implement `src/model.js`**

Use `parseGames` from `@mliebelt/pgn-parser` and `Chess` from `chess.js`. Verified parser facts are in `docs/research/tech-spike.md`: top-level moves are `game.moves`; SAN is `m.notation?.notation`; comment is `m.commentAfter ?? m.commentMove`; NAGs are `m.nag` (`string[] | null`); variations are ignored; `gameComment` is `game.gameComment?.comment`; tags are normalized with `typeof v === 'object' ? (v.value ?? '') : String(v)` (arrays unwrap first element recursively). `Date`/`Time`/`TimeControl` normalize to strings.

- **Normalize before `parseGames`:** rewrite comments followed by NAGs so the parser accepts the common `{comment} $n` order. Apply on raw PGN text: replace `/\{([^{}]*)\}\s*((?:\$\d+\s*)+)/g` with `$2{$1} ` (moves the NAG(s) before the comment, never touches `$n` inside prose), then trim. Example: `1. e4 {King pawn} $1 e5` → `1. e4 $1 {King pawn} e5`. Parser limitations that remain (comment before SAN, `%` escape lines, trailing junk) surface as readable errors.
- Header-only/empty input or zero games throws `Error('No moves found in PGN.')`; invalid FEN throws `Error('Invalid FEN in PGN header.')`.
- `const raw = m.notation?.notation`; replay with `chess.move(raw === 'Z0' ? '--' : raw)` (this also canonicalizes long algebraic SAN). On throw push `{ ply: plies.length + 1, san: raw, message: e.message }` and `break`.
- Move number: parse turn/fullmove from `startFen` (`'w'`, fullmove default 1). With `offset = startTurn === 'b' ? 1 : 0`, `moveNumber = startFullmove + Math.floor((plies.length + offset) / 2)`, `color = mv.color`.
- `cleanComment(text)` removes `/\[%[^\]]*\]/g`, collapses whitespace, returns `null` if empty; apply to both `commentAfter ?? commentMove` and `gameComment`.
- `formatPgnError(error)`: if `error.location?.start` exists return `Couldn't read PGN (line ${line}, column ${column}): ${first line of message}`; else return the first message line or `'Could not read PGN.'`.

- [ ] **Step 5: Run tests and typecheck by execution**

Run: `npm test` → all model tests PASS. Run `node -e "import('./src/model.js').then(m=>console.log(Object.keys(m)))"` → includes `buildGames`, `formatPgnError`.

- [ ] **Step 6: Commit**

```bash
git add package.json package-lock.json vite.config.js .gitignore src/model.js tests/model.test.js
git commit -m "feat: parse annotated PGN into review plies"
```

---

### Task 2: Coach presets, narration and speech helpers

**Files:**
- Create: `src/coaches.js`, `tests/coaches.test.js`

**Interfaces:**
- Consumes `Ply` from Task 1 (reads `comment`, `badge`, `moveNumber`, `color`, `san`).
- Produces `COACHES`, `speakSan(san)`, `buildNarration(ply, coach): { text, source: 'pgn'|'auto' }`, `resolveVoice(coach, voices): voice|null`, `speak(text, coach, { onEnd, onError }?): boolean`, `stopSpeaking(): void`.
- Coach shape: `{ id, name, title, accent, rate, pitch, voiceHints: string[], greeting: string, quips: Record<tone, string> }`.

- [ ] **Step 1: Write failing coach tests**

Create `tests/coaches.test.js`:

```js
import test from 'node:test'
import assert from 'node:assert/strict'
import { COACHES, buildNarration, resolveVoice, speak, speakSan } from '../src/coaches.js'

test('three coaches match the brief', () => {
  assert.deepEqual(COACHES.map((c) => [c.id, c.name, c.rate, c.pitch, c.accent]), [
    ['mara', 'Mara', 0.95, 1.0, '#1F6B5A'],
    ['bruno', 'Bruno', 1.08, 0.85, '#B45309'],
    ['ilya', 'Ilya', 0.88, 0.9, '#334155'],
  ])
  for (const c of COACHES) {
    for (const tone of ['brilliant', 'good', 'interesting', 'inaccuracy', 'mistake', 'blunder', 'quiet']) {
      assert.ok(c.quips[tone].length > 4, `${c.id}.${tone}`)
    }
  }
})

test('speakSan turns SAN into clean spoken words', () => {
  const cases = {
    e4: 'pawn to e4',
    exd5: 'e pawn takes d5',
    Nxf3+: 'knight takes f3, check',
    Qh5#: 'queen to h5, checkmate',
    'O-O': 'castles kingside',
    'O-O-O': 'castles queenside',
    'e8=Q+': 'pawn to e8, promotes to queen, check',
    Nbd2: 'knight to d2',
    Rae1: 'rook to e1',
    Qxd5: 'queen takes d5',
    '--': '--',
  }
  for (const [san, spoken] of Object.entries(cases)) assert.equal(speakSan(san), spoken)
})

test('buildNarration prefers PGN prose, otherwise move + quip by badge tone', () => {
  const mara = COACHES[0]
  const base = { moveNumber: 12, color: 'b', san: 'Nxf3+', comment: null, badge: null }
  assert.deepEqual(buildNarration({ ...base, comment: 'A fork.' }, mara), { text: 'A fork.', source: 'pgn' })
  const auto = buildNarration(base, mara)
  assert.equal(auto.source, 'auto')
  assert.ok(auto.text.startsWith('Move 12, Black: knight takes f3, check. '))
  assert.ok(auto.text.endsWith(mara.quips.quiet))
  const brilliant = buildNarration({ ...base, badge: { tone: 'brilliant' } }, mara)
  assert.ok(brilliant.text.endsWith(mara.quips.brilliant))
})

test('resolveVoice follows hints, falls back to English, then null', () => {
  const voices = [
    { name: 'Thomas', lang: 'fr-FR' },
    { name: 'Samantha', lang: 'en-US' },
    { name: 'Daniel', lang: 'en-GB' },
  ]
  const coach = { ...COACHES[0], voiceHints: ['Daniel', 'Samantha'] }
  assert.equal(resolveVoice(coach, voices).name, 'Daniel')
  assert.equal(resolveVoice({ ...coach, voiceHints: ['Nobody'] }, voices).name, 'Samantha')
  assert.equal(resolveVoice({ ...coach, voiceHints: ['Nobody'] }, [voices[0]]).name, 'Thomas')
  assert.equal(resolveVoice(coach, []), null)
})

test('speak reports failure instead of pretending to narrate when the browser API is absent', () => {
  assert.equal(speak('hello', COACHES[0], {}), false)
})
```

- [ ] **Step 2: Run tests and confirm failure**

Run: `node --test tests/coaches.test.js`
Expected: FAIL because `src/coaches.js` is missing.

- [ ] **Step 3: Implement `src/coaches.js`**

Exact coach metadata: Mara — name `Mara`, title `Patient club coach`, accent `#1F6B5A`, rate `.95`, pitch `1.0`, hints `['Google US English','Samantha','Microsoft Aria','Zira']`, greeting `Load a PGN and I'll walk you through every move.` Bruno — `Bruno`, `Blunt blitz veteran`, `#B45309`, `1.08`, `.85`, hints `['Microsoft Guy','Google UK English Male','Daniel','David']`, greeting `Give me a PGN. Let's see what happened.` Ilya — `Ilya`, `Dry endgame professor`, `#334155`, `.88`, `.9`, hints `['Google UK English Female','Microsoft Ryan','Daniel','Google US English']`, greeting `A PGN, please. We'll examine the moves in order.`

Quips (must be distinct per coach):

| tone | Mara | Bruno | Ilya |
|---|---|---|---|
| brilliant | Brilliant — that is a move worth remembering. | Brilliant. Absolute fireworks. | Brilliant. The engine would approve. |
| good | A good move; it fits the plan nicely. | Good move. Keep the pressure on. | Sound. Nothing flashy, just correct. |
| interesting | An interesting try; let's see where it leads. | Interesting. Bold, but let's see. | Unusual. We shall see whether it holds. |
| inaccuracy | Slightly loose; there was probably something more precise. | Sloppy. There was a cleaner move. | Imprecise. A small concession. |
| mistake | That costs something; let's see what changed. | That hurts. Wrong idea. | A mistake. The position has shifted. |
| blunder | That's a big swing; mistakes like this are how we learn. | Ouch. That's a blunder. | A blunder. The defence collapses. |
| quiet | Keep following the thread. | On we go. | Play on. |

- `speakSan`: strip trailing `[!?]+`; extract trailing `#`/`+` suffix (`#` → `, checkmate`, `+` → `, check`, strip before parsing); handle castling `O-O-O`/`0-0-0` → `castles queenside` and `O-O`/`0-0` → `castles kingside`; extract `=Q|=R|=B|=N` → `, promotes to queen|rook|bishop|knight`; destination = last two chars matching `[a-h][1-8]`; if capture `x`: pawn capture (`exd5`) → `${firstChar} pawn takes ${dest}`, piece capture (`Nxf3`) → `${pieceName} takes ${dest}`; otherwise piece → `${pieceName} to ${dest}`, pawn → `pawn to ${dest}`; append promotion then suffix. Unrecognized SAN returns original string.
- `resolveVoice`: use English voices (`lang` starts with `en`, case-insensitive) when any exist, else all voices; try each hint via case-insensitive substring on `name`; fallback `pool[0] ?? null`.
- `buildNarration`: comment → `{ text: comment, source: 'pgn' }`; else `Move ${moveNumber}, ${White|Black}: ${speakSan(san)}. ${coach.quips[badge?.tone ?? 'quiet']}` with `source: 'auto'`.
- `speak(text, coach, { onEnd, onError } = {})`: if `typeof window === 'undefined'` or `speechSynthesis`/`SpeechSynthesisUtterance` unavailable, return `false`. Read voices fresh via `speechSynthesis.getVoices()`; if `voices.length === 0`, return `false` (caller shows voice-unavailable note and uses the 1.8 s reading pace; never silently pretend speech started). Otherwise in `try`: `cancel()`, create utterance, resolve voice, set voice + `lang` (voice.lang or `en-US`), rate/pitch; wire `utterance.onend` → `onEnd?.()` and `utterance.onerror` → `onError?.()` through separate idempotent `ended`/`failed` guards so the first terminal event wins; call `speak(utterance)`; return `true`. Any throw returns `false` (after best-effort cancel). `stopSpeaking` guards browser support and calls `cancel()`. No voices are cached; `voiceschanged` handling lives in `main.js`.

- [ ] **Step 4: Run tests**

Run: `npm test` → model + coach tests PASS.

- [ ] **Step 5: Commit**

```bash
git add src/coaches.js tests/coaches.test.js
git commit -m "feat: add coach presets and narration helpers"
```

---

### Task 3: Static shell, design tokens, board adapter and assets

**Files:**
- Create: `index.html`, `src/styles.css`, `src/board.js`, `src/main.js` (temporary mount), `src/assets/fonts/fraunces-600-latin.woff2`, `src/assets/fonts/OFL.txt`, `public/cm-chessboard/pieces/standard.svg`, `public/cm-chessboard/extensions/markers/markers.svg`, `public/THIRD_PARTY_NOTICES.md`
- Read: `docs/research/ui-direction.md`, `docs/research/tech-spike.md`

**Interfaces:**
- `src/board.js` exports `createBoard(element, startFen): { show(fen: string, lastMove: {from:string,to:string}|null): void, flip(): void }`.
- DOM IDs consumed by Task 4 (must exist exactly): `#game-meta`, `#open-pgn-btn`, `#paste-pgn-btn`, `#sample-btn`, `#coach-select`, `#flip-btn`, `#pgn-file-input`, `#banner`, `#banner-text`, `#banner-close`, `#board`, `#empty-state`, `#empty-open`, `#empty-paste`, `#empty-sample`, `#btn-first`, `#btn-prev`, `#btn-play`, `#btn-next`, `#btn-last`, `#status-line`, `#coach-card`, `#coach-name`, `#coach-title`, `#coach-mood`, `#sound-toggle`, `#move-label`, `#move-badge`, `#speech-bubble`, `#note-kind`, `#voice-note`, `#replay-btn`, `#moves`, `#pgn-dialog`, `#pgn-textarea`, `#paste-error`, `#paste-load`, `#paste-cancel`, `#drop-overlay`; avatars use `data-avatar="mara|bruno|ilya"`.

- [ ] **Step 1: Copy only required board assets, self-host font, write notices**

```powershell
New-Item -ItemType Directory -Force public/cm-chessboard/pieces, public/cm-chessboard/extensions/markers, src/assets/fonts | Out-Null
Copy-Item -Force node_modules/cm-chessboard/assets/pieces/standard.svg public/cm-chessboard/pieces/standard.svg
Copy-Item -Force node_modules/cm-chessboard/assets/extensions/markers/markers.svg public/cm-chessboard/extensions/markers/markers.svg
Invoke-WebRequest -Uri 'https://fonts.gstatic.com/s/fraunces/v40/6NUu8FyLNQOQZAnv9bYEvDiIdE9Ea92uemAk_WBq8U_9v0c2Wa0K7iN7iQcIfJD58njt0oc7qv8.woff2' -OutFile 'src/assets/fonts/fraunces-600-latin.woff2'
Invoke-WebRequest -Uri 'https://raw.githubusercontent.com/google/fonts/main/ofl/fraunces/OFL.txt' -OutFile 'src/assets/fonts/OFL.txt'
```

Expected: exactly two files under `public/cm-chessboard/` (`pieces/standard.svg`, `extensions/markers/markers.svg`); font is ~35 KB. Never copy `staunty.svg` (CC BY-NC-SA), arrows, promotion dialog, SCSS or maps into `public/`. (cm-chessboard's runtime JS only fetches these two sprites: `assetsUrl + 'pieces/standard.svg'` and `assetsUrl + 'extensions/markers/markers.svg'`; CSS is bundled from node_modules.)

Create `public/THIRD_PARTY_NOTICES.md` (Vite copies `public/` verbatim into `dist/`): append the full license text from `node_modules/chess.js/LICENSE` (BSD-2-Clause), `node_modules/cm-chessboard/LICENSE` (MIT), `node_modules/@mliebelt/pgn-parser/LICENSE` (Apache-2.0; if absent in the package, fetch the license from its GitHub repo), and `src/assets/fonts/OFL.txt` (Fraunces, SIL OFL 1.1). Add a short header with project names/versions and a cburnett `standard.svg` asset notice: "Chess piece sprite `standard.svg` from cm-chessboard, original cburnett pieces, CC BY-SA 3.0 (https://creativecommons.org/licenses/by-sa/3.0/), unmodified." Do not claim a license for the app's own code beyond what the owner chooses.

- [ ] **Step 2: Build semantic HTML shell (`index.html`)**

Structure:
- `<header class="site-header">`: wordmark (Fraunces) + `#game-meta`; actions `#open-pgn-btn` "Open PGN", `#paste-pgn-btn` "Paste", `#sample-btn` "Sample", labeled `#coach-select` (Mara/Bruno/Ilya options), `#flip-btn` "Flip". Hidden `#pgn-file-input` (`type=file accept=".pgn,text/plain"`).
- `#banner` (`role="status" aria-live="polite" hidden`) with `#banner-text` and `#banner-close`.
- `<main class="workspace">`: `.board-panel` containing `#board`, `#empty-state` overlay (dashed drop zone: heading "Load a PGN", copy "Drop a file, paste it, or try the sample.", buttons `#empty-open`, `#empty-paste`, `#empty-sample`), `.transport` (`#btn-first`, `#btn-prev`, `#btn-play`, `#btn-next`, `#btn-last` with inline SVG icons + `aria-label`s), `#status-line` (`aria-live="polite"`).
- `.rail`: `#coach-card` (three `[data-avatar]` inline SVG glyph faces hidden except Mara; `#coach-name` Fraunces, `#coach-title`, `#coach-mood`, `#sound-toggle` with `aria-pressed="true"`, `aria-label="Coach audio"`, `title="Coach audio"`, `.speaking-bars`; `#move-label`, `#move-badge` hidden; `#speech-bubble` with fixed min-height; footer `#note-kind`, `#voice-note` hidden text `Voice unavailable — reading pace`, `#replay-btn`), `.moves-card` with heading "Moves" and `#moves` container + empty copy "No moves yet."
- `<dialog id="pgn-dialog">`: title "Paste a PGN", `#pgn-textarea`, `#paste-error` (`role="alert" hidden`), `#paste-cancel`, `#paste-load`.
- `#drop-overlay` hidden; `<footer class="site-footer">` "Runs locally in your browser · Mainline only" plus a relative link to `./THIRD_PARTY_NOTICES.md` ("Credits & licenses").
- In `<head>`: inline data-URI SVG favicon (`<link rel="icon" href="data:image/svg+xml,...">`) so hosting never 404s on `/favicon.ico`; load `src/main.js` as module. Avatar SVGs: 56px circle using `currentColor` for the accent ring; glyph faces for knight (Mara with glasses arcs + ♞), rook (Bruno cap + ♜), king (Ilya monocle dot + ♚); decorative (`aria-hidden="true"`).

- [ ] **Step 3: Style the shell (`src/styles.css`)**

Implement the UI brief tokens and layout:
- `@font-face` Fraunces from `./assets/fonts/fraunces-600-latin.woff2` (weight 600, swap); fallback `Georgia, serif`; UI stack system sans.
- `body` paper background/ink; `.site-header` 1180px max; `.workspace` grid 560px + 360px, gap 24px; cards white, radius 16px, 20px padding, single shadow; board wrapper aspect-ratio 1/1, radius 12px, overflow hidden; 44px transport buttons, radius 10px, disabled 40% opacity; current move fill `--surface-2` + 3px spruce left bar + bold; future moves muted, visited ink; pills/hidden helpers; 3px spruce `:focus-visible`.
- cm-chessboard overrides (imported CSS loads first, our file last): `.cm-chessboard.default .board .square.white { background-color: var(--board-light); }`, `.black` → `--board-dark`; coordinates legible; `.cm-chessboard .markers .marker.marker-last-move { fill: #E9C46A; opacity: .55; }`; board is read-only (no move input).
- Badge classes `.badge--brilliant/good/interesting/inaccuracy/mistake/blunder` with exact colors and white text; pill radius 999px.
- Coach card 3px top border `var(--coach-accent, #1F6B5A)`; avatar/name/mood layout; speech bubble `--surface-2`, radius 14px, min-height 72px, 15px/1.55 text; note-kind 12px uppercase; `#voice-note` 12px muted/danger inline note when `[hidden]` is removed; `#sound-toggle[aria-pressed="false"]` shows muted icon styling; Replay button ghost; speaking bars animate only while `#coach-card.is-speaking` (3 small spruce bars, subtle), hidden animation under reduced motion.
- Empty state overlay centered over board with dashed spruce border on translucent paper; `#board.is-dimmed` opacity ~.4; drop overlay fixed; dialog styled as white card with backdrop.
- ≤760px: single column (board → coach → moves), 16px padding, header wraps, `.transport` sticks to bottom (`position: sticky; bottom: 0; background: var(--bg)` with top border/shadow allowance), `#moves` max-height 280px; reduced-motion media query removes transitions/animations.
- Dialog `[open]` flex etc.; don't animate transforms under reduced motion.

- [ ] **Step 4: Implement board adapter and temporary mount**

`src/board.js` per tested snippet: import `Chessboard, BORDER_TYPE, COLOR` and `Markers`; `LAST_MOVE = { class: 'marker-last-move', slice: 'markerSquare' }` module constant; options `{ position: startFen, assetsUrl: './cm-chessboard/', style: { cssClass: 'default', borderType: BORDER_TYPE.none, pieces: { file: 'pieces/standard.svg' }, animationDuration: 0 }, extensions: [{ class: Markers, props: { autoMarkers: null } }] }`. Do not load Arrows or enable move input. `show(fen, lastMove)` calls `board.setPosition(fen)`, `board.removeMarkers(LAST_MOVE)`, then `addMarker` for `from`/`to` when `lastMove` exists. `flip()` calls `setOrientation(COLOR.black)` when currently `COLOR.white`, else `COLOR.white`.

Temporary `src/main.js`: import CSS, `createBoard`, mount board with start FEN `'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'`, mark `#board` dimmed and leave `#empty-state` visible. (Task 4 replaces this file.)

- [ ] **Step 5: Verify build and render**

Run: `npm run build` → succeeds; `dist/index.html`, `dist/cm-chessboard/pieces/standard.svg`, `dist/cm-chessboard/extensions/markers/markers.svg`, hashed Fraunces woff2, and `dist/THIRD_PARTY_NOTICES.md` present. Assert no `staunty.svg`, arrows sprite, SCSS or `.map` files under `dist/cm-chessboard/`.
Run `npm run dev` and open in Chrome at 1280×800 and 390×844: expect 64 squares, 32 pieces loaded from sprite, wood squares, dashed empty state over dimmed board, header/cards per tokens, no horizontal scrollbar at 390px, font is Fraunces (or Georgia fallback if offline), no favicon request failure. Capture screenshots for comparison.

- [ ] **Step 6: Commit**

```bash
git add index.html src/styles.css src/board.js src/main.js src/assets/fonts public/cm-chessboard public/THIRD_PARTY_NOTICES.md
git commit -m "feat: add review-desk shell, board adapter and assets"
```

---

### Task 4: Wire PGN loading, navigation, coach, speech and autoplay

**Files:**
- Create: `src/sample.js`
- Modify: `src/main.js` (replace temporary mount)

**Interfaces:**
- Consumes: `buildGames`, `formatPgnError`; `COACHES`, `buildNarration`, `speak`, `stopSpeaking`; `createBoard`; DOM IDs from Task 3.
- Produces: working single-page app; no exports from `main.js`.

- [ ] **Step 1: Add sample game (`src/sample.js`)**

Export `SAMPLE_PGN` (title/players/result plus mainline comments/NAGs; variation parsed but not shown; at least five uncommented moves for fallback; original annotations, public-domain Opera Game):

```pgn
[Event "Paris Opera House (sample)"]
[Site "Paris FRA"]
[Date "1858.??.??"]
[Round "?"]
[White "Paul Morphy"]
[Black "Duke Karl / Count Isouard"]
[Result "1-0"]

{ A classic miniature: White finishes with a rook sacrifice and a back-rank mate. Watch how every piece joins the attack. } 1. e4 { White takes the centre and opens lines for the bishop and queen. } e5 { Black mirrors, claiming an equal share of the centre. } 2. Nf3 { The knight develops with tempo and eyes d4 and e5. } 2... d6 $6 { Solid, but it blocks the bishop and leaves d6 as a target. } 3. d4 { White strikes at e5 immediately. } 3... Bg4 $5 { A speculative pin; the centre is left to White. } (3... exd4 { The safer choice: trade in the centre first. } 4. Nxd4 { White keeps a small lead in space. }) 4. dxe5 Bxf3 5. Qxf3 dxe5 6. Bc4 { The bishop points at the weak f7 square. } 6... Nf6 $2 { Development, but it walks into a tactical storm. } 7. Qb3 { Double attack: f7 and b7 both come under fire. } 7... Qe7 { Defending f7 and eyeing the e4 pawn, but the queenside is neglected. } 8. Nc3 { All of White's pieces are out; Black has only one piece developed. } 8... c6 $5 { An interesting try to hold b7 and d5, but it takes away the knight's best square. } 9. Bg5 { Pinning the knight to the queen and preparing a discovered attack. } 9... b5 $4 { A blunder: it leaves b5 as a gateway for the bishop. } 10. Nxb5 $1 { The knight crashes through and attacks both c7 and d6. } 10... cxb5 $4 { Taking the knight opens the b-file for White's bishop and rook. } 11. Bxb5+ $1 { Check. Black must block, and every block loses material. } 11... Nbd7 { The only try. } 12. O-O-O { Castling long brings the last piece into the attack. } 12... Rd8 $2 { The rook steps onto the d-file, but it will not stay there for long. } 13. Rxd7 $3 { A brilliancy: the rook sacrifice removes the defender of the back rank. } 13... Rxd7 14. Rd1 { The second rook joins with tempo. Black's queen is caught in the middle. } 14... Qe6 { Offered to slow the attack, but it does not stop the finish. } 15. Bxd7+ $1 { Another sacrifice, dragging the knight away from b8. } 15... Nxd7 16. Qb8+ $3 { The queen sacrifice forces the knight back to b8. } 16... Nxb8 17. Rd8# { Checkmate. The rook is protected by the bishop on g5, and Black's king has nowhere to go. } 1-0
```

- [ ] **Step 2: Implement `src/main.js` behavior contract**

State: `game=null`, `current=-1`, `coach=COACHES[0]`, `soundOn=true`, `autoplaying=false`, `runId=0`, `autoplayTimer=null`, `watchdogTimer=null`.

- **Boot:** mount `createBoard(#board, START_FEN)`; call `syncCoachUI()` (accent CSS var, avatar, name/title), `syncSoundUI()`, and `syncVoiceAvailability()`; register `window.speechSynthesis?.addEventListener('voiceschanged', syncVoiceAvailability)`; disable transport; `#empty-state` visible; `render()` draws greeting, note-kind "Get started", mood "Ready", and start status.
- **Voice availability:** `syncVoiceAvailability()` sets a `voiceReady` boolean from `speechSynthesis`/`SpeechSynthesisUtterance` presence and `getVoices().length > 0`; when voice becomes available it hides `#voice-note`; `showVoiceNote(true)` reveals `#voice-note` (`Voice unavailable — reading pace`). Never cache voices for speaking: `speak()` reads fresh voices each call.
- **Loading (`loadPgn(text)`):** `buildGames(text)`; take `games[0]`; error if no plies (use `errors[0]?.san` in message if present). On success: pause autoplay, set `game`, `current=-1`, hide empty state, un-dim board, update `#game-meta` (`White vs Black · Result`), render move list, `render()`. Show info banner if `games.length > 1` ("Loaded the first of N games — mainline only.") and warning banner if `game.errors.length` ("Stopped at move P: invalid move SAN."). On failure keep previous game/position untouched and show error: file/drop errors → `#banner` (`#banner-text` = `formatPgnError(err)`, error style, `role="alert"`; switch back to `role="status"` for info/warn); paste errors → `#paste-error` inside the open dialog. Banner close button hides it; info/warn auto-hide after 6s. All banner/header text set with `textContent`.
- **Inputs:** header `#open-pgn-btn`/`#empty-open` click `#pgn-file-input`; file `change` reads `file.text()` then `loadPgn`, reset input value. `#paste-pgn-btn`/`#empty-paste` call `dialog.showModal()`, clear `#paste-error`, focus `#pgn-textarea`; `#paste-load` calls `loadPgn` and closes dialog only on success (`loadPgn` returns boolean); `#paste-cancel` and dialog `cancel` close. `#sample-btn` loads `SAMPLE_PGN`; `#empty-sample` loads it. Window `dragover` prevents default and shows `#drop-overlay`; `dragleave` (relatedTarget null) hides; `drop` hides overlay, reads first file if present; invalid drop uses file error path. Non-file drops ignored.
- **Rendering `render()` (never speaks):** At `current === -1`: board start FEN, no highlight; bubble = `game?.gameComment || coach.greeting`; label "Starting position", badge hidden; note-kind = `game?.gameComment ? 'Game intro' : 'Get started'`; mood "Ready"; status = `Starting position — ${startFen.split(' ')[1] === 'b' ? 'Black' : 'White'} to move` (derived from `game?.startFen ?? START_FEN`). At `current >= 0`: `ply = game.plies[current]`; board.show(ply.fen, `{from: ply.from, to: ply.to}`); narration = `buildNarration(ply, coach)`; bubble text = narration.text; note-kind = `narration.source === 'pgn' ? 'Coach note' : 'Quick note'`; label = `${moveNumber}${color === 'w' ? '.' : '…'} ${san}`; badge = `ply.badge` (show symbol, class `badge--${tone}`, title label; hidden if null); mood from tone map (`brilliant: Delighted`, `good: Pleased`, `interesting: …interesting`, `inaccuracy: Careful.`, `mistake: Hmm.`, `blunder: Ouch.`, none `Following along`); status = `${color === 'w' ? 'White' : 'Black'} played ${san} — ${other side} to move`. Update transport disabled states (`#btn-first`/`#btn-prev` disabled when no game or `current === -1`; `#btn-next`/`#btn-last` disabled when no game or `current === plies.length - 1`; `#btn-play` disabled only when no game), play button icon/`aria-label` ("Play review"/"Pause review"), move-list current/visited/future classes + `aria-current`. `render()` itself never starts speech; callers below decide when to speak the text that `render()` just displayed.
- **Move list:** build once per game with `document.createElement`/`textContent`: one `.move-row` per full move with number cell, white button (index 0,2,…), black button (index 1,3,… or empty placeholder); each button `.move-btn` has `data-index`, SAN text, then badge span if present (`class="badge badge--tone"`, `title=label`, textContent symbol). Clicking calls `goTo(index)` (manual). On render, scroll current button into view with `block:'nearest'`.
- **Speaking:** `currentNarration()` returns `{ text, source }` for the currently displayed state (start intro or `buildNarration(currentPly, coach)`). `speakCurrent(onEnd, onError)`: if `!soundOn` return false; add `.is-speaking` to `#coach-card`; call `speak(narration.text, coach, { onEnd: () => { remove .is-speaking; onEnd?.() }, onError: () => { remove .is-speaking; showVoiceNote(true); onError?.() } })`; if it returns true call `showVoiceNote(false)` and return true; otherwise remove `.is-speaking`, call `showVoiceNote(true)`, and return false. `#replay-btn` (or `S`): `pauseAutoplay()`; if `!soundOn` set `soundOn = true` and `syncSoundUI()`; `render()` (ensures bubble matches coach); `speakCurrent()`. `#sound-toggle`: `pauseAutoplay()`; `soundOn = !soundOn`; `syncSoundUI()` (sets `aria-pressed=String(soundOn)`; accessible name stays "Coach audio"); if on → `speakCurrent()`, else → `stopSpeaking()`, remove `.is-speaking`, hide voice note. Changing `#coach-select`: `pauseAutoplay()`; set `coach`; `syncCoachUI()`; `render()` (re-derives bubble using new coach's greeting/quips for the same ply); if `soundOn`, `speakCurrent()` — bubble text and spoken text are always identical.
- **Navigation:** `goTo(index, { fromAutoplay = false } = {})` clamps `-1..plies.length-1`; if not fromAutoplay, `pauseAutoplay()`; sets `current`; calls `render()`; if not fromAutoplay && `soundOn`, calls `speakCurrent()` (failure shows note, no advance). Prev/next step; first → `-1`; last → last index. Manual navigation pauses autoplay and invalidates the run token.
- **Autoplay:** `togglePlay()` on `#btn-play` or Space: return if no game; if `autoplaying` → `pauseAutoplay()`; else if `current === plies.length - 1`, set `current = -1` and `render()`; set `autoplaying = true`, update play button, `const token = ++runId`, call `autoplayNext(token)`. `autoplayNext(token)`: return unless `token === runId && autoplaying`; if `current >= plies.length - 1` → stop at end (`autoplaying = false`, `runId++`, clear timers, update play button; do NOT wrap); else `goTo(current + 1, { fromAutoplay: true })`. For the newly displayed ply create per-ply `settled=false`, `finish(delay)` (if settled return; settled=true; clear `watchdogTimer` and `autoplayTimer`; return unless token===runId && autoplaying; set `autoplayTimer = setTimeout(() => { if (token===runId && autoplaying) autoplayNext(token) }, delay)`), and `watchdogTimer = setTimeout(() => { if (settled || token !== runId || !autoplaying) return; removeSpeaking(); showVoiceNote(true); finish(1800) }, 8000)`. If `!soundOn` → `finish(1800)`; else `const started = speakCurrent(() => finish(250), () => finish(1800))`; if `!started` → `finish(1800)`. Timeout/error path therefore uses 1.8 s reading pace, normal completion uses 250 ms, watchdog covers never-firing `onend`; every path checks the token. `pauseAutoplay()`: `runId++`, `autoplaying=false`, clear `autoplayTimer` and `watchdogTimer`, `stopSpeaking()`, remove `.is-speaking`, update play button. Manual goTo/move click/coach switch/sound toggle all pause autoplay.
- **Flip:** `#flip-btn` calls `board.flip()`, toggles `aria-pressed`.
- **Keyboard:** `keydown` on window; return if `e.ctrlKey || e.metaKey || e.altKey`; return if target closest `input, textarea, select, [contenteditable="true"]`; Space also returns if target closest `button, a`. Handle ArrowLeft (prev), ArrowRight (next), Home (`-1`), End (last), Space (toggle play; preventDefault), `s`/`S` (replay; preventDefault), `f`/`F` (flip). All navigation only when game loaded. Space on body must not scroll.
- **Cleanup:** `beforeunload` → `stopSpeaking()`, clear `autoplayTimer`, remove the `voiceschanged` listener. Never inject PGN text via `innerHTML`; static avatar/icon markup is inline in HTML.

- [ ] **Step 3: Run unit tests and build**

Run: `npm test` → all model/coach tests PASS. Run: `npm run build` → succeeds, no warnings about unresolved imports/assets.

- [ ] **Step 4: Browser smoke check (dev server)**

Run `npm run dev`, open in Chrome at 1280×800, then check:
1. Empty state shows; "Sample" loads Opera Game, 34 plies, `#game-meta` shows Morphy vs Duke Karl / Count Isouard · 1-0, start bubble shows game intro, board at start position.
2. Next → board shows 1.e4 with ochre `e4`/`e2` highlight, bubble "White takes the centre…", badge `!` Good, mood "Pleased". Next → 1...e5. At `2...d6` expect `?!` Inaccuracy; at `3...Bg4` `!?` Interesting; at `6...Nf6` `?` Mistake; at `9...b5` `??` Blunder; at `13.Rxd7` `!!` Brilliant; variation (`3...exd4` / `Nxd4`) never appears in move list.
3. Step onto `4...Bxf3` (ply 8) → no badge, bubble reads "Move 4, Black: bishop takes f3. Keep following the thread." (default coach Mara) with note-kind "Quick note". Switch coach to Bruno: same ply, bubble re-renders with Bruno's accent/avatar and his quip "On we go." (bubble text equals `currentNarration().text`; never Mara's quip with Bruno's voice). Switch back to Mara.
4. Click move 17.Rd8# in list → board final position, checkmate comment, End/Next disabled. Flip flips orientation. Press Home with a custom-FEN black-to-move PGN → status reads "Starting position — Black to move".
5. Sound toggle/ARIA: initial `#sound-toggle` has accessible name "Coach audio" and `aria-pressed="true"`; clicking pauses autoplay, sets `aria-pressed="false"` and stops speaking; clicking again sets `"true"` and speaks the current line.
6. Real audio (if machine has voices): manual Next speaks current line; Play from start auto-advances after `onend` and stops at 17.Rd8#; pressing Play at end restarts from 1.e4. With sound off, autoplay advances every ~1.8s (no note because muted, no rapid advance). Rapidly pressing Next during autoplay, or clicking a move, must not let a stale callback advance later or jump extra plies.
7. TTS failure paths: with sound on and voices unavailable (e.g., Chrome headless/0 voices, or DevTools console `window.SpeechSynthesisUtterance = undefined` before pressing Play), pressing Play must show "Voice unavailable — reading pace", advance roughly every 1.8s (not every 250 ms), and never hang; manual Next still shows the bubble text. If a fake voice is injected (`speechSynthesis.getVoices = () => [{ name:'Fake', lang:'en-US' }]`, `speechSynthesis.speak = () => {}`), autoplay must advance after the ~8s watchdog + 1.8s delay, not hang. No console errors.
8. Keyboard: ArrowRight/Left, Home/End, Space, S, F work; Ctrl/Cmd+F and Ctrl+S are not hijacked; typing in the paste textarea and pressing Space/arrows/Home/End does not navigate or flip.
9. Error/format paths: Paste malformed PGN → dialog stays open with inline error; Cancel keeps current game and position. Drop a non-PGN/text file → red banner, current game untouched. Paste `1. e4 {King pawn} $1 e5 {Symmetric reply.} $4` → loads, e4 shows comment + `!`, e5 shows comment + `??`. Paste two-game PGN (duplicate sample) → first game loads + info banner. Multi-line/long comment fits bubble.

- [ ] **Step 5: Commit**

```bash
git add src/main.js src/sample.js
git commit -m "feat: wire PGN loading, navigation, coaches and autoplay"
```

---

### Task 5: Polish, accessibility and final QA

**Files:**
- Modify: `index.html`, `src/styles.css`, `src/main.js` (only fixes found below)
- Test: browser checks + `tests/*.test.js`

**Interfaces:** none new; preserve Task 1–4 interfaces.

- [ ] **Step 1: Security and edge-case browser checks**

Using dev server and Chrome (real browser, not only jsdom):
1. Paste sample whose first move comment is `<img src=x onerror="window.__xss=1"> <script>window.__xss=2</script> & "quotes" 🚀`; load, step to it: text is shown literally, `window.__xss` is undefined, no dialog/alert. Fix any sink using `innerHTML` with `textContent`/DOM nodes.
2. Paste sample with comment longer than 400 characters: bubble expands without clipping/overlapping move list; at 390px no horizontal overflow.
3. During autoplay, rapidly click Next/Prev/coach/sound: no extra advance occurs after the click; play icon reflects paused. If a stale callback advances, fix by checking run token/autoplaying before every advance.
4. Paste an empty/whitespace PGN and header-only PGN: readable error shown, no crash, previous game (if any) untouched.
5. Step through a move with no comment while switching coaches: bubble text equals the spoken line for the selected coach (one `buildNarration` derivation); `#voice-note` appears only when narration fails/unavailable and clears once voices load (`voiceschanged`) or a later narration starts.

- [ ] **Step 2: Responsive, a11y and visual polish pass**

Verify in browser at 1440×900, 1024×768, 390×844:
- 1440: content max 1180px, 560px board and 360px rail, board is square, 3px coach accent border, single shadow consistent, no clipped badge/coach name.
- 390: single column board → coach → moves, sticky transport at bottom with 44px targets, move list max-height 280px, header actions wrap without horizontal scroll, paste dialog fits with 16px margins.
- Keyboard-only pass: Tab reaches every header/empty/transport/coach/move dialog control with visible spruce focus ring; Enter/Space activate buttons; focus returns sensibly after closing dialog; move buttons and badges have accessible names (e.g., "Move 1, White, e4, Good"); `#sound-toggle` has accessible name "Coach audio" and `aria-pressed="true"` when sound is on / `"false"` when muted; selected move has `aria-current="true"` (fix if missing).
- Toggle `prefers-reduced-motion: reduce` in DevTools Rendering: speaking bars static or hidden, no transitions/animations; board flip/step instant.
- Contrast spot-check tokens: ink/paper, muted/paper (13px text ≥4.5:1 or darken `--muted`), white text on all badge colors. If a badge fails 4.5:1, darken only that background until it passes (for example `!?` `#B7791F` → `#8A5A12`) and record the final value.
- Check text truncation: long player names wrap/truncate in `#game-meta` (ellipsis, max-width), long coach names not clipped in fixed layouts.
If anything fails, edit CSS/markup/JS minimally and re-run checks.

- [ ] **Step 3: Final test/build verification**

Run: `npm test` → all tests PASS.
Run: `npm run build` → succeeds; run `npm run preview` and open the preview URL: load Sample, step, flip, paste error, mobile width all still work from `dist/` (not just dev). Verify:
- `dist/cm-chessboard/` contains only `pieces/standard.svg` and `extensions/markers/markers.svg`; no `staunty.svg`, no arrows/promotion assets, no `.scss`/`.map`.
- `dist/THIRD_PARTY_NOTICES.md` exists and contains chess.js BSD-2, cm-chessboard MIT, pgn-parser Apache-2.0, cburnett CC BY-SA 3.0, Fraunces OFL 1.1.
- `dist/index.html` references assets only via relative URLs (`./assets/...`), has an inline favicon, and no root-absolute `/assets` or `/cm-chessboard` references exist in `dist/index.html` or `dist/assets/*.js|css`.
- No runtime `fetch`/XHR/CDN URLs to external hosts remain (self-hosted font/sprites only).

- [ ] **Step 4: Commit**

```bash
git add index.html src/styles.css src/main.js tests src
git commit -m "chore: polish accessibility and verify edge cases"
```

---

### Task 6: GitHub Pages deployment + README

**Files:**
- Create: `.github/workflows/deploy.yml`, `README.md`
- Read: `docs/superpowers/specs/2026-12-15-pgn-coach-viewer-design.md` (Deployment), `public/THIRD_PARTY_NOTICES.md`

**Interfaces:**
- Workflow triggers on push to `main` and `workflow_dispatch`; builds `dist/` and deploys to the `github-pages` environment. No app code changes.

- [ ] **Step 1: Create the Pages workflow**

Create `.github/workflows/deploy.yml`:

```yaml
name: Deploy to GitHub Pages

on:
  push:
    branches: [main]
  workflow_dispatch:

permissions:
  contents: read
  pages: write
  id-token: write

concurrency:
  group: pages
  cancel-in-progress: false

jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - name: Checkout
        uses: actions/checkout@v7
      - name: Setup Node
        uses: actions/setup-node@v7
        with:
          node-version: 24
          cache: npm
      - name: Configure Pages
        uses: actions/configure-pages@v6
      - name: Install dependencies
        run: npm ci
      - name: Test
        run: npm test
      - name: Build
        run: npm run build
      - name: Upload Pages artifact
        uses: actions/upload-pages-artifact@v5
        with:
          path: dist

  deploy:
    needs: build
    runs-on: ubuntu-latest
    environment:
      name: github-pages
      url: ${{ steps.deployment.outputs.page_url }}
    steps:
      - name: Deploy to GitHub Pages
        id: deployment
        uses: actions/deploy-pages@v5
```

Check: YAML is valid; actions use the version majors verified on 2026-12-15 (`checkout@v7`, `setup-node@7.x`, `configure-pages@v6`, `upload-pages-artifact@v5`, `deploy-pages@v5`); permissions include `pages: write` and `id-token: write`; deploy job has `needs: build` and `environment: github-pages`. No secrets are referenced.

- [ ] **Step 2: Write `README.md`**

Include:
- 2-line description: static PGN coach viewer; loads annotated PGN in the browser only (no upload, no account), hosted on GitHub Pages.
- **Use it:** `https://<owner>.github.io/<repo>/` placeholder plus the one-time setup: create a **public** GitHub repo (free plan; Pages sites are public even if repo is private, and private-repo Pages needs a plan that allows it), push this project to branch `main`, open **Settings → Pages → Build and deployment → Source: GitHub Actions**, wait for the "Deploy to GitHub Pages" workflow. Every later push to `main` redeploys.
- **Local dev:** Node 24+; `npm install`, `npm run dev`, `npm test`, `npm run build`, `npm run preview`. Warn: don't open `dist/index.html` via `file://` (ES modules and board sprite loading need HTTP/HTTPS); use `npm run preview` or Pages.
- **Using the app:** Open PGN (file picker) / drag-drop / Paste / Sample; annotated PGN comments become coach notes, NAGs `!`, `?`, `!!`, `??`, `!?`, `?!` become badges; moves without comments get a quick generated note; mainline only; first game loads; `[SetUp]/[FEN]` supported; valid `{comment} $n` order is normalized. Keyboard shortcuts ←/→, Home/End, Space play/pause, S replay, F flip; ignore in text fields.
- **Coaches & voice:** Mara/Bruno/Ilya; browser speech synthesis; voices and quality depend on device/browser (best in desktop Chrome/Edge/Safari with system voices; mobile needs a tap to start audio); if no voice is available, the app shows "Voice unavailable — reading pace" and autoplays at a fixed reading pace; no API keys/cloud TTS. No private PGNs in the repo.
- **Limits / non-goals:** no engine/eval/LLM, no variation browsing, no annotations/arrows, no cloud TTS, no accounts.
- **Credits & licenses:** link `THIRD_PARTY_NOTICES.md` (deployed copy at `./THIRD_PARTY_NOTICES.md`): chess.js BSD-2-Clause, @mliebelt/pgn-parser Apache-2.0, cm-chessboard MIT, standard.svg pieces cburnett CC BY-SA 3.0, Fraunces SIL OFL 1.1. Research notes links (`docs/research/`, design/plan docs optional).

- [ ] **Step 3: Local subpath deployment check (simulates `/<repo>/`)**

Run `npm run build`. Copy `dist/` to a temporary folder `<tmp>/site/pgn-coach/` and serve `<tmp>/site` on `http://127.0.0.1:4179` with a throwaway Node static server (not committed). Open `http://127.0.0.1:4179/pgn-coach/` in Chrome, with the server logging request paths:
- Listed requests all start with `/pgn-coach/`: `/pgn-coach/`, `/pgn-coach/assets/index-*.js`, `/pgn-coach/assets/index-*.css`, `/pgn-coach/assets/fraunces-*.woff2` (hashed), `/pgn-coach/cm-chessboard/pieces/standard.svg`, `/pgn-coach/cm-chessboard/extensions/markers/markers.svg`. No requests to `/assets/...`, `/cm-chessboard/...`, or external hosts. No 404s, including favicon (data URI).
- Page renders 32 pieces; Sample loads, 34 plies, Next steps, flip works, paste error stays in dialog, mobile viewport (390px) has no horizontal scroll.
Also check `npm run preview` at root still works. Stop the temp server afterward.

- [ ] **Step 4: Live deploy (only if a GitHub remote exists)**

Check `git remote -v`. If a remote is configured: push `main`, ensure Pages source is GitHub Actions (via repo Settings, or `gh api` if authenticated), watch the workflow and verify the resulting `https://<owner>.github.io/<repo>/` loads with no failed requests; test on a real phone. If no remote exists (current workspace has none), stop here and report that live deployment is pending repo creation/push; do not claim a live URL. Record the manual follow-up in the final report.

- [ ] **Step 5: Commit**

```bash
git add .github/workflows/deploy.yml README.md
git commit -m "ci: deploy PGN coach viewer to GitHub Pages"
```

---

## Plan self-review

- Spec coverage: annotated PGN load via file/drop/paste/sample (Task 4), NAG-after-comment normalization (Task 1), mainline stepping + move list + flip (Task 4), board highlight (Task 3/4), coach card + 3 personas + TTS + autoplay + sound toggle/replay + keyboard (Task 2/4), resilient TTS error/watchdog/voiceschanged (Task 2/4/5), coach-switch bubble/audio contract (Task 4/5), responsive/reduced-motion/a11y (Task 3/5), empty/error/fallback states (Task 4/5), only-required assets + third-party notices (Task 3/5), GitHub Pages workflow + README + subpath proof (Task 6). No engine/LLM/variations/accounts added.
- Architecture-critique trace: B1 → spec Goals/Constraints/Deployment + Task 6; B2 → Task 2 `speak({onEnd,onError})`/fresh voices/no-voices false + Task 4 watchdog/error delay/voice note/`voiceschanged` + Task 5 checks; S1 → Task 6 subpath run + inline favicon; S2 → Task 4 coach change calls `render()` then `speakCurrent()`; S3 → `soundOn` + fixed "Coach audio" + `aria-pressed`; S4 → Task 1 normalization + regression test; S5 → Task 3 targeted two-file asset copy + `public/THIRD_PARTY_NOTICES.md`; N1 → Task 4 status from `startFen`; N2 → Task 4 modifier guard; N3 → spec file list updated (`src/model.js`, tests/model.test.js, deployment files).
- Type consistency: `Game`/`Ply`/badge used by model, coaches and main; `speak(text, coach, { onEnd, onError })` used by Task 4; `render()` no longer takes a speak flag; board interface `{show, flip}` used by Task 4; DOM IDs for Task 3 (including `#voice-note`) match Task 4 consumers. UI brief's `?!` omission is resolved as badge tone `inaccuracy`/`#C2410C`, while `?` mistake is `#B45309`.
- Scope guard: no new runtime deps beyond the three pinned libraries; no test framework, CSS framework, router, store or state library; deployment uses the standard Pages workflow, no custom server or secrets.
