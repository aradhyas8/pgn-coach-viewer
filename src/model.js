import { parseGames } from '@mliebelt/pgn-parser'
import { Chess } from 'chess.js'

export const NAG_BADGES = {
  $3: { symbol: '!!', label: 'Brilliant', tone: 'brilliant' },
  $1: { symbol: '!', label: 'Good', tone: 'good' },
  $5: { symbol: '!?', label: 'Interesting', tone: 'interesting' },
  $6: { symbol: '?!', label: 'Inaccuracy', tone: 'inaccuracy' },
  $2: { symbol: '?', label: 'Mistake', tone: 'mistake' },
  $4: { symbol: '??', label: 'Blunder', tone: 'blunder' },
}

const BADGE_PRIORITY = ['$4', '$2', '$6', '$5', '$3', '$1']
const KEY_MOMENT_TONES = new Set(['blunder', 'mistake', 'inaccuracy', 'brilliant'])

export function isKeyMoment(ply) {
  return Boolean(ply?.badge && KEY_MOMENT_TONES.has(ply.badge.tone))
}

// Parser rejects the common `{comment} $n` order; move NAGs in front of comments.
// An intro comment before move 1 has no move to attach a NAG to, so orphan NAGs there are dropped.
export function normalizePgn(pgn) {
  const lines = String(pgn ?? '').replace(/^\uFEFF/, '').split('\n')
  let split = 0
  while (split < lines.length && (lines[split].trim() === '' || /^\s*\[[^\]]*\]\s*$/.test(lines[split]))) split += 1
  const headers = lines.slice(0, split).join('\n')
  let movetext = lines.slice(split).join('\n')
  movetext = movetext.replace(/^(\s*\{[^{}]*\}\s*)((?:\$\d+\s*)+)/, '$1')
  movetext = movetext.replace(/\{([^{}]*)\}\s*((?:\$\d+\s*)+)/g, '$2{$1} ')
  return `${headers}${headers ? '\n' : ''}${movetext}`.trim()
}

function tagValue(value) {
  if (value == null) return ''
  if (Array.isArray(value)) return tagValue(value[0])
  if (typeof value === 'object') return tagValue(value.value)
  return String(value)
}

function normalizeTags(tags = {}) {
  return Object.fromEntries(Object.entries(tags).map(([key, value]) => [key, tagValue(value)]))
}

export function cleanComment(text) {
  const cleaned = String(text ?? '').replace(/\[%[^\]]*\]/g, ' ').replace(/\s+/g, ' ').trim()
  return cleaned || null
}

function pickBadge(nags) {
  if (!Array.isArray(nags)) return null
  const code = BADGE_PRIORITY.find((candidate) => nags.includes(candidate))
  return code ? { code, ...NAG_BADGES[code] } : null
}

function buildVariationLine(variationMoves, branchFen) {
  const chess = new Chess(branchFen)
  const plies = []
  for (const move of Array.isArray(variationMoves) ? variationMoves : []) {
    const raw = move?.notation?.notation
    const fenBefore = chess.fen()
    const [, , , , , fullmoveRaw = '1'] = fenBefore.split(' ')
    let played
    try {
      played = chess.move(raw === 'Z0' ? '--' : raw)
    } catch {
      break
    }
    plies.push({
      ply: plies.length + 1,
      moveNumber: Number.parseInt(fullmoveRaw, 10) || 1,
      color: played.color,
      san: played.san,
      from: played.from,
      to: played.to,
      fenBefore,
      fen: chess.fen(),
      comment: cleanComment(move.commentAfter ?? move.commentMove),
      badge: pickBadge(move.nag),
      variations: [],
    })
  }
  if (plies.length === 0) return null
  const first = plies[0]
  return {
    label: `${first.moveNumber}${first.color === 'w' ? '.' : '…'} ${first.san}`,
    startFen: branchFen,
    plies,
  }
}

function buildGame(parsed, index) {
  const headers = normalizeTags(parsed.tags)
  const rawFen = headers.FEN?.trim()
  let chess
  try {
    chess = new Chess(rawFen || undefined)
  } catch {
    throw new Error('Invalid FEN in PGN header.')
  }
  const startFen = rawFen || new Chess().fen()
  const [, startTurn = 'w', , , , startFullmoveRaw = '1'] = startFen.split(' ')
  const startTurnOffset = startTurn === 'b' ? 1 : 0
  const startFullmove = Number.parseInt(startFullmoveRaw, 10) || 1

  const moves = Array.isArray(parsed.moves) ? parsed.moves : []
  const plies = []
  const errors = []

  for (const move of moves) {
    const raw = move?.notation?.notation
    const fenBefore = chess.fen()
    let played
    try {
      played = chess.move(raw === 'Z0' ? '--' : raw)
    } catch (error) {
      errors.push({ ply: plies.length + 1, san: raw ?? '', message: error.message })
      break
    }
    const comment = cleanComment(move.commentAfter ?? move.commentMove)
    const plyIndex = plies.length
    const variations = []
    for (const variationMoves of Array.isArray(move.variations) ? move.variations : []) {
      const line = buildVariationLine(variationMoves, fenBefore)
      if (line) variations.push(line)
    }
    plies.push({
      ply: plyIndex + 1,
      moveNumber: startFullmove + Math.floor((plyIndex + startTurnOffset) / 2),
      color: played.color,
      san: played.san,
      from: played.from,
      to: played.to,
      fenBefore,
      fen: chess.fen(),
      comment,
      badge: pickBadge(move.nag),
      variations,
    })
  }

  return {
    index,
    headers,
    startFen,
    gameComment: cleanComment(parsed.gameComment?.comment),
    plies,
    hasVariations: plies.some((ply) => ply.variations.length > 0),
    errors,
  }
}

// Split a multi-game file at tag blocks that begin after movetext. Only used when
// whole-file parsing fails, so one malformed later game cannot block a valid one.
function splitGameChunks(text) {
  const chunks = []
  let current = []
  let sawMovetext = false
  let braceDepth = 0
  for (const line of text.split('\n')) {
    const trimmed = line.trim()
    const startsTag = trimmed.startsWith('[') && braceDepth === 0
    if (startsTag && sawMovetext) {
      chunks.push(current.join('\n'))
      current = []
      sawMovetext = false
    }
    current.push(line)
    if (!startsTag && trimmed !== '' && braceDepth === 0) sawMovetext = true
    for (const char of line) {
      if (char === '{') braceDepth += 1
      else if (char === '}' && braceDepth > 0) braceDepth -= 1
    }
  }
  if (current.length > 0) chunks.push(current.join('\n'))
  return chunks.map((chunk) => chunk.trim()).filter(Boolean)
}

function addBuiltGame(game, built) {
  if (!Array.isArray(game?.moves) || game.moves.length === 0) return null
  try {
    built.push(buildGame(game, built.length))
    return null
  } catch (error) {
    return error
  }
}

export function buildGames(pgn) {
  const normalized = normalizePgn(pgn)
  let parsed
  try {
    parsed = parseGames(normalized)
  } catch (error) {
    const built = []
    let lastError = error
    for (const chunk of splitGameChunks(normalized)) {
      try {
        for (const game of parseGames(chunk)) {
          const buildError = addBuiltGame(game, built)
          if (buildError) lastError = buildError
        }
      } catch (chunkError) {
        lastError = chunkError
      }
    }
    if (built.length > 0) return built
    throw lastError
  }

  const games = Array.isArray(parsed) ? parsed : []
  const hasMoves = games.some((game) => Array.isArray(game?.moves) && game.moves.length > 0)
  if (!hasMoves) throw new Error('No moves found in PGN.')

  const built = []
  let firstError = null
  for (const game of games) {
    const buildError = addBuiltGame(game, built)
    if (buildError && !firstError) firstError = buildError
  }
  if (built.length === 0) throw firstError ?? new Error('No moves found in PGN.')
  return built
}

export function formatPgnError(error) {
  const message = String(error?.message ?? error ?? 'Could not read PGN.').split('\n')[0].trim()
  const start = error?.location?.start
  const base = message || 'Could not read PGN.'
  if (start?.line) return `Couldn't read PGN (line ${start.line}, column ${start.column ?? 1}): ${base}`
  return base
}
