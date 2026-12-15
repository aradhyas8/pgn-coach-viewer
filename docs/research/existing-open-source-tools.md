# Existing open-source chess PGN coach tools

Checked 2026-12-15 against GitHub metadata and each project's README/source.
Want: load an annotated PGN, step through it like Chess.com Game Review, hear a per-move explanation, pick a coach/voice, stay lightweight.

## Shortlist

| Project | License | Stars | What it actually does | Missing for us |
|---|---|---:|---|---|
| [brumar/chess-postmortem-skills](https://github.com/brumar/chess-postmortem-skills) | MIT (repo `LICENSE`; GitHub API reports NOASSERTION) | 81 | Claude Code skills: Stockfish analysis -> annotated PGN + standalone HTML viewer; separate narrated MP4 (piper TTS, subtitles, arrows, eval gauge). | Not a lightweight interactive tool. Needs Claude Code + Python + Stockfish + ffmpeg; full run ~1 hour. Viewer has no per-move audio or coach picker. Audio is baked into a video. |
| [SikamikanikoBG/patzer](https://github.com/SikamikanikoBG/patzer) | MIT | 95 | Full self-hosted Chess.com alternative. PGN paste, Stockfish Game Review, AI coach (Ollama/LM Studio/vLLM), review teacher with browser Web Speech API and selectable TTS voice. | Heavy Docker/Node app, not a small viewer. It re-analyzes the game and drops PGN comments on import ([pgnImport.ts](https://github.com/SikamikanikoBG/patzer/blob/main/server/src/chess/pgnImport.ts)); does not narrate existing annotations. One coach character, not a coach roster. |
| [aminghuf/chesspirit](https://github.com/aminghuf/chesspirit) | MIT | 4 | Very similar self-hosted review app with AI coach, PGN paste, browser TTS voice setting. | Same limits as Patzer plus much smaller project. |
| [T-Julsgaard/Chess-Review](https://github.com/T-Julsgaard/Chess-Review) | GPL-3.0 | 31 | Browser extension for Chess.com/Lichess (also paste PGN/URL), bundled Stockfish, move classifications, eval graph, short engine explanations, coach appearance setting. | Extension, not a standalone annotated-PGN player. README lists no spoken narration. |
| [rlefko/chessbeast](https://github.com/rlefko/chessbeast) | GPL-3.0 | 4 | CLI annotator: Stockfish + Maia2 + OpenAI -> coach-style annotated PGN. | Produces text only (CLI, no player/audio). Needs OpenAI key and multi-service setup. |
| [Rishi-varma06/vox-play](https://github.com/Rishi-varma06/vox-play) | None found (no LICENSE file; GitHub API null) | 1 | Capstone project. PGN/Lichess link -> engine + template/LLM commentary -> TTS audio + self-contained HTML player with board, captions, eval bar, move list. Persona (`analytical`/`energetic`) and voice provider flags. | Unlicensed (cannot legally reuse as-is), very new/experimental. Generates commentary itself; ignores annotated PGN. No coach roster. |
| [HrishikeshDevdikar19/Chess-PGN-Move-Reader](https://github.com/HrishikeshDevdikar19/Chess-PGN-Move-Reader) | README says MIT; no LICENSE file, API null | 0 | Single static HTML/JS page. Upload/paste PGN, chessboard.js + chess.js, arrow/button stepping, Space reads the move via Web Speech API, move sounds. | Strips comments/variations ([index.html](https://github.com/HrishikeshDevdikar19/Chess-PGN-Move-Reader/blob/main/index.html)); no explanations, no coach selection, no coaches. License is not actually granted without a LICENSE file. |
| [bg2bg7/pgn-audio](https://github.com/bg2bg7/pgn-audio) | None found (no LICENSE file) | 0 | Web player + Studio for `.pgna`: PGN/Lichess arrows + pre-recorded per-move audio clips, subtitles, timeline auto-play, manual stepping. | Unlicensed. Needs recorded clips; no TTS, no coach selection. Useful as a format/UX reference only. |
| [Polyfoci/chesslapods](https://github.com/Polyfoci/chesslapods) | MIT | 1 | Python scripts turning PGNs into sound/MP4/GIF. | Scratchy audio, not move explanations or a coach. |
| [DarrellThomas/en-parlant](https://github.com/DarrellThomas/en-parlant) | GPL-3.0 | 3 | TTS fork of En Croissant desktop GUI. Speaks moves aloud (auto-narrate), many TTS providers/languages, engine analysis. | Heavy Tauri desktop app; announces moves, not annotated commentary; no coach roster. |
| [mliebelt/pgn-viewer](https://github.com/mliebelt/pgn-viewer) | GPL-3.0 | 188 | Mature embeddable PGN viewer web component (chess.js + Chessground + pgn-reader/parser); comments and variations supported. | Library only: no audio, no coach, GPL-3.0. |

Also checked and rejected as not relevant: chesslapods-style PGN-to-sound tools, 3D/voice chess games, generic Stockfish GUIs (Nibbler/Lucas/En Croissant style), and abandoned 0-star PGN viewers.

## Verdict

**No existing project matches all four requirements**: annotated-PGN-as-script, lightweight/static, per-move spoken narration, selectable coach.

Two projects are closest in different halves:

1. **brumar/chess-postmortem-skills** is the best fit for producing the annotated PGN + polished viewer/visual narration. It is MIT and active, but it is an agent workflow, not the simple player requested.
2. **Patzer / Chesspirit** are the best fit for the "Game Review + AI coach + TTS" product, but they are full self-hosted web apps, regenerate analysis instead of reading annotations, and are far heavier than "very simple lightweight tool".

**Recommendation:** build the small custom viewer. Keep it as one static page using `chess.js` (BSD-2-Clause) and a lightweight board, parse comments/NAGs from the supplied PGN, and use browser `speechSynthesis` with coach presets (voice + rate + pitch + tone). Optionally accept brumar-generated annotated PGNs later. Do not copy code from the unlicensed projects (`vox-play`, `pgn-audio`, `Chess-PGN-Move-Reader` files).

## Sources

- https://github.com/brumar/chess-postmortem-skills (README, LICENSE, `examples/game-010`)
- https://github.com/SikamikanikoBG/patzer (README, `server/src/chess/pgnImport.ts`, `web/src/components/ReviewTeacher.tsx`, `web/src/lib/tts.ts`)
- https://github.com/aminghuf/chesspirit (README)
- https://github.com/T-Julsgaard/Chess-Review (README)
- https://github.com/rlefko/chessbeast (README)
- https://github.com/Rishi-varma06/vox-play (README)
- https://github.com/HrishikeshDevdikar19/Chess-PGN-Move-Reader (README, `index.html`)
- https://github.com/bg2bg7/pgn-audio (README, `packages/web/package.json`)
- https://github.com/Polyfoci/chesslapods (README)
- https://github.com/DarrellThomas/en-parlant (README)
- https://github.com/mliebelt/pgn-viewer (readme.md)
