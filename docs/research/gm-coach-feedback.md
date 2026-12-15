# GM/Coach-Perspective Review: Coach's Desk

*GM/coach-lens review, not written by a titled player. Based on the README, design spec, `model.js`, `coaches.js`, `main.js`, and bundled sample.*

## 1. Coach's verdict

Coach's Desk is a **well-built annotated-PGN player, not yet a coach**. What helps: board synced to comments, clickable/steppable moves, spoken comments, side selector, careful parsing.

But the chess value is the loaded annotations. A thin PGN becomes a notation reader with confident filler; wrong annotations are taught with authority. Missing: key-moment selection, variation playback, retrieval practice, a session summary, pattern tracking, and engine truth. Autoplay over every move encourages nodding, not recall.

Current misleading behaviour:

- **The bundled sample has annotation errors.** 7.Qb3 "Double attack: f7 and b7": bishop c4 attacks f7; Qb3's diagonal is blocked by it (Qb3 attacks b7). 7...Qe7 "eyeing the e4 pawn" is blocked by Black's own e5 pawn. 2...d6 is called "Solid" yet tagged `$6` (inaccuracy). 10.Nxb5 supposedly attacks "c7 and d6", but d6 is empty; 10...cxb5, a near-forced recapture, is tagged `??`.
- **Fallback quips and labels overclaim.** `buildNarration` turns any badge into praise/blame with no explanation; `??` becomes "Ouch. That's a blunder." `!!` is displayed as "Brilliant" as if objective. These are annotator opinions, not verified truth.
- **"Your move" is only a label.** Side selection changes unannotated fallback pronouns; annotated comments stay verbatim and often criticise both players as a neutral/White annotator.

## 2. Top product improvements, prioritized

### A. No-AI, static GitHub Pages fixes

1. **Honest provenance and fallbacks (highest trust win).** Label notes "PGN annotation", not "Coach note". On uncommented moves, replace quips with a neutral prompt ("What is the threat? What would you play?") or SAN read-out. Mark badges as annotator marks; fix the sample errors.
2. **Key moments + factual summary.** Add `fenBefore` per ply; key moments come from NAGs (`??`, `?`, `?!`, `!!`, optional `!`). Add **Review key moments**, **Only my moves**, and an end summary: your blunder/mistake/inaccuracy counts versus your opponent's, plus the moment list. No invented accuracy or rating.
3. **Predict-then-reveal.** At a key moment, stop on `fenBefore`, hide the next move and bubble, and ask: "Your move. What is your candidate, and what is the opponent threatening?" Answer aloud or in a note, reveal, self-grade **Got it / Missed it**. Without an engine, self-grading plus an explanation is the honest option.
4. **Alternatives and variations.** The parser sees variations but discards them. Keep a small tree with SAN, comments, and badges; add chips (`Main line`, `3...exd4`) to step through and **Back to main line**. At key moments, show "Alternative considered", or say none is annotated. This supplies "why this move is better" without AI: the annotator's comparison.
5. **Local blunder journal.** Bookmark key moments into `localStorage`: `{ game, side, move, fenBefore, myMove, betterIdea, rule, errorTag, dueDate }`; add due review and Markdown/JSON export. No backend.

### B. High-leverage upgrades needing Stockfish and/or an LLM

- **Stockfish first, in a Web Worker.** Self-host a single-threaded WASM/JS build under `public/` (lazy-load on "Analyse"; no CDN, no COOP/COEP headers). For each user move, store eval before/after (White POV, centipawns or mate), best move, and two short PVs. Show an eval bar and the best line as a clickable variation; classify with transparent, phase/level-adjusted thresholds (roughly 50 cp inaccuracy, 100–150 mistake, 250–300 blunder). Keep "Brilliant" rare: only a sound sacrifice or only-move; otherwise "Best", "Great", "Inaccuracy", "Mistake", "Blunder". An offline Node annotator writing enriched PGN/JSON avoids slow mobile analysis.
- **"Why this move is better" in four layers.** (1) Eval change. (2) Engine PV against the played move. (3) Human feature: development, king safety, pawn structure, activity, or motif. (4) Takeaway rule and recall question. Stockfish supplies (1)–(2); an LLM may phrase (3)–(4) **only from engine facts and validated lines**.
- **LLM architecture for static Pages.** Preferred: an offline annotator script (Stockfish + optional LLM) outputs static enriched PGN/JSON for the existing viewer: no backend, no browser keys, private PGNs stay local. Runtime rewriting needs bring-your-own-key (privacy warning); worse. Validate every SAN/PV with `chess.js`; never let the model invent tactics or evaluations.
- **Personalization.** Use saved side plus a level selector (beginner/club/advanced) to tune key-moment density, not truth. Rewrite verified "White/Black" to "you/opponent"; focus summaries on your errors and missed wins. Personas change tone only; all give identical chess advice. Add "Next time, check…" from your top error tags.

## 3. Training loop: use this app to improve

1. **Choose games.** One or two own slow games weekly (15+10 or longer), losses/draws first, plus one annotated master game. Skip blitz review; speed hides errors.
2. **Annotate before verifying.** Mark `?!`, `?`, `??` where unsure. After each key move write: "I missed… Better was… Because… Rule:…". Then verify and correct the note. Guessing first is the learning.
3. **Review by prediction.** At each key moment, use the pre-move board, say your candidate and the opponent's threat aloud, then reveal. Mark Got it/Missed it. Spend 5–10 minutes on 3–5 key moments, not 40 moves equally.
4. **Blunder journal and patterns.** Log only key moments. Tag causes: `missed opponent threat`, `hanging piece`, `king safety`, `development`, `pawn structure`, `endgame`, `time trouble`, `greed`. Write one rule in your words. Re-solve due entries from `fenBefore` at 1, 3, 7, 14, and 30 days. Count tags weekly; choose one focus.
5. **Weekly routine (~2 hours).**
   - **Mon (30 min):** review one slow own game, annotate key moments, write 3–5 journal entries.
   - **Tue/Thu (20 min each):** re-solve due journal positions, then 10 minutes of theme tactics for the top tag.
   - **Wed (25 min):** master game (start with the Opera Game): predict at key moments, extract one rule.
   - **Sat (45 min):** play one slow game with one focus; log key moments only.
   - **Sun (15 min):** tally tags, set next week's focus, schedule reviews.

Track key moments caught/missed, journal items solved, top two tags, and one weekly focus.

## 4. Quick wins and what not to build

1. **Honest fallbacks and labels** (hours): neutral unannotated prompt, "PGN annotation" label, annotator-mark badges, corrected sample.
2. **Key moments + factual summary** (small): `fenBefore`, key-ply list, "Review key moments" / "Only my moves", counts only.
3. **Predict-then-reveal + self-grade** (medium): hide move and bubble at key moments; reveal and record Got it/Missed it.
4. **Variation/alternative playback** (medium): keep parsed variations, chips, step and return.
5. **Local blunder journal + Markdown export** (medium): bookmark key moments, tag cause, add one rule, review due items.

**Do not build yet:** accounts/cloud sync, database, social features, runtime chatbot, opening explorer, puzzle generator, play mode, more personas/voices, video export, or accuracy/rating scores without an engine. Skip LLM commentary without chess truth, and skip an engine until the no-AI loop is used.

## 5. Worked example: Opera Game, 9...b5??

**What the app says now.**
- `9...b5 ??` — "A blunder: it leaves b5 as a gateway for the bishop." Mood: "Ouch."
- `10.Nxb5 !` — "The knight crashes through and attacks both c7 and d6." (d6 is empty.)
- `10...cxb5 ??` — "Taking the knight opens the b-file for White's bishop and rook."

**What a real coach would say.**
- **Before Black moves:** "Check king safety first. Black is behind in development: only the f6-knight is out, the king is on e8, and Bg5 pins that knight to the queen. The bishop on c4 already eyes f7."
- **The move:** "9...b5?? tries to chase the bishop but ignores a forcing reply. 10.Nxb5! invests the knight for the b- and c-pawns: 10...cxb5 11.Bxb5+ Nbd7 12.O-O-O, and White has open lines and every piece joining the attack while Black's king is stuck. 10...cxb5 is a near-forced recapture, not a second independent blunder; the mistake was 9...b5."
- **Alternative:** "More stubborn was 9...Qd7, breaking the pin and preparing ...Nbd7 and development before touching queenside pawns."
- **The sequence:** "12...Rd8 13.Rxd7! sacrifices the rook to remove the d7 knight. After 13...Rxd7 14.Rd1, White gains tempo on the rook; 14...Qe6 15.Bxd7+! Nxd7 16.Qb8+! Nxb8 17.Rd8#. The queen check drags the knight back to b8; the bishop on g5 guards d8."
- **Takeaway rule:** "With your king uncastled and pieces undeveloped, do not chase pieces with pawn moves. Ask what forcing checks and sacrifices the push allows; develop or unpin first. Judge the decision, not the forced recapture."

The difference is not the `??` badge. It is the threat, the concrete forcing line, the alternative, and a transferable rule.
