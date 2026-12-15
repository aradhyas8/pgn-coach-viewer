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

// Parser rejects the common `{comment} $n` order; move NAGs in front of comments.
export function normalizePgn(pgn) {
  return String(pgn ?? '')
    .replace(/\{([^{}]*)\}\s*((?:\$\d+\s*)+)/g, '$2{$1} ')
    .trim()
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
    let played
    try {
      played = chess.move(raw === 'Z0' ? '--' : raw)
    } catch (error) {
      errors.push({ ply: plies.length + 1, san: raw ?? '', message: error.message })
      break
    }
    const comment = cleanComment(move.commentAfter ?? move.commentMove)
    const plyIndex = plies.length
    plies.push({
      ply: plyIndex + 1,
      moveNumber: startFullmove + Math.floor((plyIndex + startTurnOffset) / 2),
      color: played.color,
      san: played.san,
      from: played.from,
      to: played.to,
      fen: chess.fen(),
      comment,
      badge: pickBadge(move.nag),
    })
  }

  return {
    index,
    headers,
    startFen,
    gameComment: cleanComment(parsed.gameComment?.comment),
    plies,
    hasVariations: moves.some((move) => Array.isArray(move.variations) && move.variations.length > 0),
    errors,
  }
}

export function buildGames(pgn) {
  const parsed = parseGames(normalizePgn(pgn))
  if (!Array.isArray(parsed) || parsed.length === 0 || !parsed[0]?.moves?.length) {
    throw new Error('No moves found in PGN.')
  }
  return parsed.map((game, index) => buildGame(game, index))
}

export function formatPgnError(error) {
  const message = String(error?.message ?? error ?? 'Could not read PGN.').split('\n')[0].trim()
  const start = error?.location?.start
  const base = message || 'Could not read PGN.'
  if (start?.line) return `Couldn't read PGN (line ${start.line}, column ${start.column ?? 1}): ${base}`
  return base
}
