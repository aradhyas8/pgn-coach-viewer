import test from 'node:test'
import assert from 'node:assert/strict'
import { Chess } from 'chess.js'
import { buildGames, formatPgnError, isKeyMoment } from '../src/model.js'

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

test('records fenBefore and builds playable mainline-attached variations', () => {
  const [game] = buildGames(ANNOTATED)
  assert.equal(game.plies[0].fenBefore, game.startFen)
  assert.equal(game.plies[1].fenBefore, game.plies[0].fen)
  const variations = game.plies[2].variations // attached to 2. Nf3: (2. f4?! ... exf4 $4)
  assert.equal(variations.length, 1)
  const [line] = variations
  assert.equal(line.label, '2. f4')
  assert.equal(line.startFen, game.plies[2].fenBefore)
  assert.deepEqual(line.plies.map((p) => p.san), ['f4', 'exf4'])
  assert.equal(line.plies[0].comment, "King's Gambit.")
  assert.equal(line.plies[0].badge.symbol, '?!')
  assert.equal(line.plies[1].badge.symbol, '??')
  assert.equal(line.plies[1].fenBefore, line.plies[0].fen)
  assert.deepEqual(line.plies[0].variations, [])
  assert.equal(game.plies[0].variations.length, 0)
})

test('isKeyMoment flags annotator key-moment marks', () => {
  const [game] = buildGames('1. e4 $1 e5 $5 2. Nf3 $2 Nc6 $6 3. Bb5 $4 a6 $3 4. Ba4')
  const flags = Object.fromEntries(game.plies.map((p) => [p.san, isKeyMoment(p)]))
  assert.deepEqual(flags, { e4: false, e5: false, Nf3: true, Nc6: true, Bb5: true, a6: true, Ba4: false })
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

test('keeps an intro comment followed by orphan NAG(s) before move 1', () => {
  const [game] = buildGames('{Intro words.} $1 1. e4 e5 *')
  assert.equal(game.gameComment, 'Intro words.')
  assert.equal(game.plies.length, 2)
  const [tagged] = buildGames('[Event "Intro"]\n[White "A"]\n[Black "B"]\n\n{Tagged intro.} $1 $2 1. d4 d5 *')
  assert.equal(tagged.gameComment, 'Tagged intro.')
  assert.equal(tagged.plies.length, 2)
})

test('loads the first game that has moves when an earlier game is empty', () => {
  const games = buildGames('[Event "Empty"]\n[Result "*"]\n\n*\n\n[Event "Real"]\n[White "A"]\n[Black "B"]\n\n1. e4 e5 *')
  assert.equal(games.length, 1)
  assert.equal(games[0].headers.Event, 'Real')
  assert.equal(games[0].plies.length, 2)
})

test('skips a broken later game when the first game is valid', () => {
  const games = buildGames('[Event "Good"]\n[White "A"]\n[Black "B"]\n\n1. e4 *\n\n[Event "Bad"]\n[SetUp "1"]\n[FEN "not a fen"]\n\n1. e4 *')
  assert.equal(games.length, 1)
  assert.equal(games[0].headers.Event, 'Good')
  assert.equal(games[0].plies.length, 1)
})

test('a syntax error in a later game does not block a valid first game', () => {
  const games = buildGames('[Event "Good"]\n[White "A"]\n[Black "B"]\n\n1. e4 e5 *\n\n[Event "Bad"]\n[White "C"]\n[Black "D"]\n\n1. d4 {unterminated')
  assert.equal(games.length, 1)
  assert.equal(games[0].headers.Event, 'Good')
  assert.equal(games[0].plies.length, 2)
})

test('loads a later playable game when the first game has a bad FEN', () => {
  const games = buildGames('[Event "Bad FEN"]\n[SetUp "1"]\n[FEN "not a fen"]\n\n1. e4 *\n\n[Event "Good"]\n[White "A"]\n[Black "B"]\n\n1. d4 d5 *')
  assert.equal(games.length, 1)
  assert.equal(games[0].headers.Event, 'Good')
  assert.equal(games[0].plies.length, 2)
})

test('still throws when no game in a multi-game PGN is playable', () => {
  assert.throws(() => buildGames('[Event "Bad"]\n[SetUp "1"]\n[FEN "not a fen"]\n\n1. e4 *'), /Invalid FEN in PGN header\./)
  let malformed
  try { buildGames('[Event "Bad"]\n\n1. e4 {unterminated') } catch (error) { malformed = error }
  assert.ok(malformed)
  assert.match(formatPgnError(malformed), /line \d+, column \d+/i)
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
