**Verdict: REVISE** — The lean four-module architecture fits the forces and relative paths should work on Pages, but the GitHub Pages requirement is absent from both spec and plan, and the TTS failure path can make autoplay sprint silently through a game on phones.

| # | Dimension | Score | Justification |
|---|---|---|---|
| 1 | Requirement & quality-attribute fidelity | 🔴 | Goals, non-goals and constraints are explicit, but GitHub Pages hosting ("use from anywhere") appears nowhere in spec or plan and has no deployment path. |
| 2 | Boundary quality (cohesion/coupling) | 🟢 | Small modules with clear ownership; `main.js` orchestration is right-sized, pure logic stays DOM-free, and only cm-chessboard gets an adapter. |
| 3 | Pattern restraint (forces-based) | 🟢 | No framework, store, DI or layering; the only wrappers isolate real externals, and rejected alternatives have reasons. |
| 4 | Data & state modeling | 🟡 | Core state is simple, but sound-toggle ARIA state is inverted, coach switching can desync spoken text from the bubble, and custom-FEN start status is hardcoded. |
| 5 | Change tolerance (YAGNI) | 🟢 | No speculative seams; future extensibility is named in research, not built. |
| 6 | Failure & scale realism | 🔴 | Malformed PGN and stale-callback handling are good, but TTS errors are treated as speech completion, valid NAG-after-comment PGNs fail, and subpath hosting is never exercised. |
| 7 | Decision capture & legibility | 🟡 | Library and UI decisions are well documented with alternatives; hosting topology, mobile-TTS limits and parser restrictions are not captured. |

### Blockers

**B1 · `blocker` · Requirement & quality-attribute fidelity**
- **Anchor:** `specs/...design.md:8` calls the product "tiny, local"; goals and constraints (`:12-35`) omit hosting. The plan has no deploy task or workflow: Task 5 ends with local-only README steps (`plans/...md:462-470`), `dist/` is gitignored (`:48`), and only `git init` is mentioned (`:70`). The workspace has docs only, no `.github/`, and is not a git repo.
- **Why:** A relative Vite build is deployable in principle, but nothing publishes it. No Pages source, workflow, repo/branch setup, or URL exists, so the added requirement is currently unmet.
- **Direction:** Add GitHub Pages to the spec constraints and quality attributes. Add one deploy task: CI on the default branch runs `npm ci`, tests and build, then uploads `dist/` and deploys via the standard Pages Actions; document the one-time Pages setting and resulting `/<repo>/` URL.

**B2 · `blocker` · Failure & scale realism**
- **Anchor:** `plans/...md:285` wires `onend` and `onerror` to the same `onEnd`; `:401` treats `speakCurrent()` returning `true` as success and advances after 250 ms, using the 1.8 s fallback only when muted, the API is missing, or `speak()` throws. `tech-spike.md:98` warns to handle `voiceschanged`, but the plan has no listener. QA only checks audio "if machine has voices" (`plan:417`).
- **Why:** When the API exists but speech fails—no voice, synthesis error, policy block—the error is treated as a finished sentence and autoplay advances every 250 ms with no narration. If `onend` never fires, autoplay hangs. Async voice loading also makes the first utterance ignore coach voice hints.
- **Direction:** Separate completion from error. On error, use the fixed reading delay and surface a voice-unavailable state, never the 250 ms advance. Add a maximum-wait timer, handle `voiceschanged` or resolve voices when speaking, and smoke-test on a real phone browser.

### Should-fix

**S1 · `should-fix` · Requirement & quality-attribute fidelity**
- **Anchor:** `plan:16` sets `base: './'` and `plan:346` sets `assetsUrl: './cm-chessboard/'`. Verified in installed `cm-chessboard@8.15.8`: runtime URLs are string concatenation (`ChessboardView.js:494`, `Markers.js:197`). `plan:460` verifies only `npm run preview` at the root.
- **Why:** Root preview passes while a project Pages site is served from `/<repo>/`. The relative choices are probably correct for Pages URLs ending in `/`, but sprite loading at the subpath is exactly the fragile part and remains unproven.
- **Direction:** Serve `dist/` locally under a subpath (for example `/pgn-coach/`) or smoke-test the deployed Pages URL. Confirm sprite XHRs hit `/<repo>/cm-chessboard/...` and no root-absolute `/assets` or `/cm-chessboard` URLs exist.

**S2 · `should-fix` · Data & state modeling**
- **Anchor:** `plan:400` preserves the current bubble on coach switch, then speaks the current line; `plan:284` generates fallback narration from the new coach's quips, and `speakCurrent()` recomputes narration.
- **Why:** On an uncommented move, switching Mara → Bruno leaves Mara's quip visible while Bruno's quip is spoken. Bubble and audio disagree.
- **Direction:** On coach change, re-render the current ply (or intro at `-1`) from `buildNarration(ply, newCoach)`, then speak that displayed narration. One derivation path.

**S3 · `should-fix` · Data & state modeling**
- **Anchor:** `plan:327` initializes `aria-pressed="false"`; `plan:392` starts `muted=false` (sound on); `plan:400` makes `aria-pressed` follow `muted` while the label flips between "Mute coach" and "Unmute coach".
- **Why:** Screen readers get contradictory state and action: either "not pressed" means sound is on, or the pressed button is named with the opposite action.
- **Direction:** Track one state (`soundOn` or `muted`), use a fixed accessible name such as "Coach audio" with `aria-pressed` reflecting on/off, or drop `aria-pressed` and keep only the action label.

**S4 · `should-fix` · Failure & scale realism**
- **Anchor:** `tech-spike.md:26,93` records that NAG-after-comment PGNs fail to parse and suggests normalizing. `plan:165-171` has no normalization. Verified against the installed parser: `1. e4 {King pawn} $1 e5` throws.
- **Why:** "Load an annotated PGN" fails outright on a common valid annotated form.
- **Direction:** Normalize `{comment} $n` to `$n {comment}` before parsing and add a regression test. Keep other parser limitations documented with an actionable error.

**S5 · `should-fix` · Requirement & quality-attribute fidelity**
- **Anchor:** `plan:314` copies all of `cm-chessboard/assets/*` into `public/`, which includes `pieces/staunty.svg` (CC BY-NC-SA) plus SCSS/maps; `plan:319` says never use staunty. Other README credit lines likely do not carry the license notices required by the bundled MIT/BSD/Apache dependencies.
- **Why:** The public Pages artifact redistributes an unused non-commercial asset, and a short README credit line may not satisfy bundled dependency notice requirements.
- **Direction:** Copy only the needed files (`chessboard.css`, `markers.css`, `markers.svg`, `pieces/standard.svg`) and ship a small third-party notices file containing required license texts in the repo and `dist/`.

### Nits

**N1 · `nit` · Data & state modeling**
- **Anchor:** `plan:397` hardcodes `"Starting position — White to move"` at `current === -1`, while custom FEN with Black to move is explicitly supported and tested (`plan:132-139`).
- **Direction:** Derive the side to move from `startFen`, or make the start status color-neutral.

**N2 · `nit` · Failure & scale realism**
- **Anchor:** `plan:403` handles `s`/`S` and `f`/`F` with `preventDefault()` but no modifier check.
- **Direction:** Ignore shortcuts when Ctrl, Cmd or Alt is held so browser find/save work.

**N3 · `nit` · Decision capture & legibility**
- **Anchor:** `spec:82` names `src/pgn.js`; the plan creates `src/model.js` (`plan:38`).
- **Direction:** Update the spec file list while adding the hosting constraint.

**Bottom line:** Keep the small design; add the Pages deployment and subpath proof, and fix the TTS error path, sound-toggle semantics and coach-switch rendering contract before coding.
