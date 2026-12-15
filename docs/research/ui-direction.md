# UI Direction — Chess Game Review Viewer (v1)

## Direction: Warm review desk

Light editorial "coach's desk": warm paper, white cards, deep spruce, wood-brown board. Chess.com-inspired only in structure (board left, coach rail + move list right, NAG badges) — no copied assets/trademarks. Fraunces display serif makes it feel like a reviewed score sheet, not SaaS/purple-gradient slop. Flat colors only, no gradients.

**Font:** Fraunces 600 (Google Fonts, headings/wordmark only) + system stack for UI: `-apple-system,"Segoe UI",Roboto,Arial,sans-serif`.

## Tokens (`:root`)

`--bg:#F7F3EC` paper · `--surface:#FFFFFF` cards · `--surface-2:#EFE9DD` hover/inset · `--ink:#1C1917` text · `--muted:#6B6459` secondary · `--line:#E2D9C8` borders · `--spruce:#23483E` primary/focus · `--spruce-2:#1B3831` hover · `--board-light:#EAD9B8` · `--board-dark:#9C6B4F` · `--last-move:#E9C46A` at 55% overlay.

Semantic: success `#1F7A4D`, warn `#B45309`, danger `#B42318`.

**NAG badges** (pill, white text, after SAN — meaning by text, not color alone):

| NAG | Meaning | Color |
|---|---|---|
| `!!` | Brilliant | `#0F766E` |
| `!` | Good | `#15803D` |
| `!?` | Interesting | `#B7791F` |
| `?` | Mistake | `#C2410C` |
| `??` | Blunder | `#B91C1C` |
| none | book/quiet | no badge |

## Type / space / shape

- Scale: 32 Fraunces 600 wordmark · 20 Fraunces 600 card titles · 15/1.55 coach speech · 14/1.45 moves · 13 secondary · 12/600 uppercase labels (`.04em`) · 11 board coordinates.
- Spacing: 4px grid (8/12/16/24/32). Card padding 20px desktop, 16px mobile.
- Radius: cards 16px, controls 10px, pills 999px, board 12px.
- One shadow: `0 1px 2px rgba(28,25,23,.06),0 8px 24px rgba(28,25,23,.06)`. No glows.
- Focus: `:focus-visible` 3px `--spruce` outline, 2px offset.

## Layout

**Desktop:** max-width `1180px`, 24px padding. Header (~56px): wordmark left; Load/Sample/Paste, coach `<select>`, Flip right. Grid `minmax(0,560px) 360px`, gap 24px.

- Left: square board (`aspect-ratio:1`, max 560px, coordinates inside edges), transport bar beneath (44px buttons: first/prev/play-pause/next/last), status line (`Move 12… Nf3 — White to move`).
- Right: coach card, then move-list card. Move list = White|Black SAN table, move numbers muted, rows 36px, internal scroll `max-height:min(420px,55vh)`.

**≤760px:** single column, 16px padding. Header wraps, controls become a full-width button row. Order: board → coach card → move list (`max-height:280px`). Transport bar sticks to viewport bottom so stepping never requires scrolling past the coach card.

## Coach card

Top to bottom: 56px circular avatar + name (20px Fraunces) + mood pill beneath; speaker button right. Speech bubble (`--surface-2`, 14px radius, small tail to avatar, `min-height:72px` to prevent layout jump). Buttons: **Listen** (spruce primary) + **Replay** (ghost); caption `Coach note` vs `Auto-note`. Switching coach keeps current move, swaps avatar/name/accent/mood. Avatars: inline SVG glyph faces in colored circles — no image assets.

| Coach | Vibe | Avatar | Accent | TTS |
|---|---|---|---|---|
| **Mara** | Patient club coach, explains *why* | ♞ + glasses arcs, spruce ring | `#1F6B5A` | rate .95, pitch 1.0 |
| **Bruno** | Blunt blitz veteran, punchy verdicts | ♜ + flat cap, rust ring | `#B45309` | rate 1.08, pitch .85 |
| **Ilya** | Dry endgame professor | ♚ + monocle dot, slate ring | `#334155` | rate .88, pitch .9 |

Mood from NAG: `!!` Delighted · `!` Pleased · `!?` "…interesting" · `?` "Hmm." · `??` "Ouch." · none "Following along". Accent tints only badge + 3px top border of card.

## Move list & controls

Current move: `--surface-2` fill + 3px spruce left bar + bold SAN. Visited: ink on white. Future: muted. Hover: `--surface-2`. Click seeks. Keyboard: ←/→ step, Space play/pause (outside form fields), Home/End. Autoplay 1.8s/move, stops at end; manual step pauses it. Disabled transport at ends (40% opacity). Flip changes board/coordinate orientation only. Check shown by red ring on king square.

## States

- **Empty:** dashed drop zone over starting position at 40% opacity: "Load a PGN — drop a file, paste it, or try the sample."
- **Error:** danger banner under header (`role="alert"`, parser's first useful line); previous game/position untouched. Non-PGN drop hits same banner.
- **No comment:** generated fallback from SAN+NAG, e.g. "`Nf3` — solid developing move." / "`Qxh5??` — that hangs the queen." Bubble is never empty.

## Polish details

1. Ochre last-move wash over wood-tone squares — tactile, not default blue-widget.
2. Fixed-height bubble + per-NAG mood pill: stepping feels like conversation.
3. Current move triple-marked (fill/bar/bold) — colorblind-safe, scannable.
4. Editorial serif + numbered score-sheet table — identity distinct from dashboards.
5. `prefers-reduced-motion`: transitions/flips instant, no fades. `color-scheme: light` pinned for v1.

## Out of v1

No engine/eval bar, accounts, saving, themes, drag-to-move, or sound beyond TTS. Board is step/click only.
