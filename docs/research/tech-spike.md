# Tech spike: PGN → ply model → static board

Verified 2026-12-14 in `C:\Users\aradhya\AppData\Local\Temp\opencode\tech-spike` (Node 24.18, Vite 8.4.3, headless Chrome): real npm installs, run in Node and in a Vite build opened in Chrome.

| Package | Version | License | Notes |
|---|---|---|---|
| `@mliebelt/pgn-parser` (+ `@mliebelt/pgn-types` 1.0.4) | 1.5.0 | Apache-2.0 | one UMD bundle, 527 KB raw |
| `chess.js` | 1.4.0 | BSD-2-Clause | ESM + CJS |
| `cm-chessboard` | 8.15.8 | MIT (code) | ES modules, zero deps |

Vite build of all three: **141 KB JS (37.4 KB gzip) + 9.6 KB CSS**; works in `vite dev`, `vite build`/`preview`, Node ESM.

## 1. `@mliebelt/pgn-parser` 1.5.0

```js
import { parseGames } from '@mliebelt/pgn-parser'
const games = parseGames(pgn) // [{ tags, gameComment, moves, messages }]; SyntaxError on bad PGN
```

- `parseGames` handles 1..n games, CRLF/BOM, games without blank separators. `parseGame` throws on multi-game. `parse(..., {startRule:'pgn'})` returns `{moves}` (its `.d.ts` wrongly says `PgnMove[]`).
- **Move fields:** `moveNumber` (set on White moves; `null` on Black unless printed — number by ply index), `turn` (`'w'|'b'`), `notation.notation` (raw SAN incl. `+ # =Q`; long algebraic stays `e2-e4`), `commentAfter` (cleaned prose, may be `undefined`), `commentMove` (rarely set; use `commentAfter ?? commentMove`), `commentDiag` (`null` or `{comment?, eval?, clk?, colorArrows?, colorFields?}`), **`nag`** (not `nags`; `string[] | null`), `variations`.
- **NAGs:** `!`→`$1`, `?`→`$2`, `!!`→`$3`, `??`→`$4`, `!?`→`$5`, `?!`→`$6`; literal `$4`, `$14` stay `"$4"`, `"$14"`.
- **Variations:** `variations: PgnMove[][]` on the move before `(` (`1. e4 e5 (1... c5 …)` → on `e5`); elements are full moves, nested variations inside. Ignore for stepping.
- **Comments:** `{Opening}` before move 1 → `gameComment.comment`. Diagnostics stripped from prose: `{Ruy Lopez. [%eval 0.3]}` → `commentAfter: "Ruy Lopez."`, `commentDiag.eval: 0.3` (mate `[%eval #-2]` → `"#-2"`). Diagnostics-only comment → `commentAfter: undefined`. `;` comments keep leading space.
- **Headers:** `Date`/`Time` → objects, `TimeControl` → array, numeric `WhiteElo` → number; `"?"` stays string + `messages` entry. Normalise: `typeof v === 'object' ? v.value : String(v)`.
- **Rejected (`peg$SyntaxError` with `location.start.line/column`, `errorHint`):** NAG after comment (`e4 {c} $1`), comment before SAN (`2. {pre} Nf3`), `%` escape lines, trailing junk, header-only PGN. NAGs must precede comments: `e4 $1 $2 {c}`.
- **Bundler:** pure JS, no Node builtins/`eval`; Vite handles it. 100-game `chess.js` benchmark (6,193 plies) parsed + validated in ~0.85 s, 0 failures.

## 2. `chess.js` 1.4.0

```js
import { Chess } from 'chess.js'
const chess = new Chess(startFen || undefined) // invalid FEN throws
const mv = chess.move(san) // throws Error('Invalid move: Ke3'); { san, from, to, color, piece, captured?, promotion?, flags }
const fen = chess.fen()
```

Accepts SAN with `+ # =Q`, long algebraic (`e2-e4`), parser output. Use `mv.from/mv.to` for highlight. Parser's null move `"Z0"` → `chess.move('--')` works (pass, `a8a8`).

## 3. `cm-chessboard` 8.15.8

```js
import { Chessboard, BORDER_TYPE } from 'cm-chessboard'
import { Markers } from 'cm-chessboard/src/extensions/markers/Markers.js'
import { Arrows, ARROW_TYPE } from 'cm-chessboard/src/extensions/arrows/Arrows.js'
import 'cm-chessboard/assets/chessboard.css'
import 'cm-chessboard/assets/extensions/markers/markers.css'
import 'cm-chessboard/assets/extensions/arrows/arrows.css'

const LAST_MOVE = { class: 'marker-last-move', slice: 'markerSquare' } // module constant
const board = new Chessboard(document.getElementById('board'), {
  position: game.startFen,
  assetsUrl: './cm-chessboard/', // copy cm-chessboard/assets/* to public/cm-chessboard/
  style: { cssClass: 'green', borderType: BORDER_TYPE.none, pieces: { file: 'pieces/standard.svg' }, animationDuration: 0 },
  extensions: [{ class: Markers, props: { autoMarkers: null } }, { class: Arrows }],
})
board.setPosition(ply.fen) // state sync; promise resolves after rAF paint
board.addMarker(LAST_MOVE, ply.from); board.addMarker(LAST_MOVE, ply.to)
board.addArrow(ARROW_TYPE.info, ply.from, ply.to)
board.removeMarkers(LAST_MOVE); board.removeArrows()
```

```css
.cm-chessboard .markers .marker.marker-last-move { fill: #ffd54a; opacity: .55; }
```

- No jQuery. `#board` needs non-zero width (`clientWidth`; ResizeObserver resizes). Read-only = never call `enableMoveInput()`.
- **Last-move highlight is not built in:** custom `Markers` type (matched by object identity — keep constant) or arrow. `removeMarkers(type)` filters by reference.
- **Assets:** `assetsCache: true` (default) XHR-fetches `assetsUrl + pieces/standard.svg` and extension sprites into hidden `#cm-chessboard-sprite` divs. Needs HTTP(S) (not `file://`); strict CSP needs `connect-src 'self'`. Copy `assets/` (sprites + CSS; `.scss`/`.map` optional).
- **Licences:** code MIT; `pieces/standard.svg` (default) Wikimedia CC BY-SA 3.0; `pieces/staunty.svg` CC BY-NC-SA 4.0 (non-commercial). Attribution required.
- Browser run: 64 squares, 32 pieces, sprite loaded, 2 markers + 1 arrow after stepping to ply 6.

## Recommendation: modules and tests

```
index.html             shell, <div id="board">
public/cm-chessboard/  copied assets
src/model.js           buildGames(pgn) -> [{headers, startFen, gameComment, plies, errors}]
src/board.js           showPly(ply|null), highlight, arrow
src/speech.js          speechSynthesis + 3 coach presets (voice/rate/pitch/tone)
src/main.js            state, move list, bubble, keyboard
test/model.test.js     node:test
```

Ply: `{ ply, moveNumber, color, san, from, to, fen, comment, nags: [{code, symbol}] }`. Keep fallback speech in the coach layer: `ply.comment ?? template(ply)`; model stays DOM-free for `node --test`.

NAG symbols (PGN spec §10): `$1 ! $2 ? $3 !! $4 ?? $5 !? $6 ?! $7 □ $10 = $13 ∞ $14 ⩲ $15 ⩱ $16 ± $17 ∓ $18 +− $19 −+ $132 ⇆ $146 N`; unknown → raw `$n`.

Tests: annotated fixture (comments, `$1/$2/$4`, variation, `[%eval]`) → mainline count, per-ply comment, variation absent, FEN at ply 1/end; multi-game → 2 games; FEN-start game; `comment: null` fallback case; illegal SAN truncates with `errors[0]`; malformed PGN exposes line/column.

## Pitfalls

- **NAG-after-comment PGN fails to parse:** show `errorHint`/line, or pre-normalise `{...} $n` → `$n {...}`.
- **Multi-game:** pick `games[0]` or add selector; never pass multi-game text to `parseGame`.
- **`gameComment`** is separate: show at ply 0 or prepend to ply 1.
- **Missing comments are normal:** every move needs fallback text; empty -> `null`.
- **Variations:** iterate top-level `moves` only; don't render variations.
- **CSP/offline:** self-host JS/CSS/sprites, no CDN. `speechSynthesis` availability/voices vary (0 voices in headless Chrome); handle `voiceschanged` and missing API.

**Recommendation:** adopt the three pinned versions; `parseGames` + `chess.js` + `cm-chessboard` Markers highlight. Budget ~141 KB JS (37 KB gzip). Spike code/screenshot: `C:\Users\aradhya\AppData\Local\Temp\opencode\tech-spike`.
