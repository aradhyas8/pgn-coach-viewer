const PIECE_NAMES = { K: 'king', Q: 'queen', R: 'rook', B: 'bishop', N: 'knight' }
const PROMO_NAMES = { Q: 'queen', R: 'rook', B: 'bishop', N: 'knight' }

export const COACHES = [
  {
    id: 'mara',
    name: 'Mara',
    title: 'Patient club coach',
    accent: '#1F6B5A',
    rate: 0.95,
    pitch: 1.0,
    voiceHints: ['Google US English', 'Samantha', 'Microsoft Aria', 'Zira'],
    greeting: "Load a PGN and I'll walk you through every move.",
    lead: 'Okay, ',
    quips: {
      brilliant: 'Brilliant — that is a move worth remembering.',
      good: 'A good move; it fits the plan nicely.',
      interesting: "An interesting try; let's see where it leads.",
      inaccuracy: 'Slightly loose; there was probably something more precise.',
      mistake: "That costs something; let's see what changed.",
      blunder: "That's a big swing; mistakes like this are how we learn.",
      quiet: 'Keep following the thread.',
    },
  },
  {
    id: 'bruno',
    name: 'Bruno',
    title: 'Blunt blitz veteran',
    accent: '#B45309',
    rate: 1.08,
    pitch: 0.85,
    voiceHints: ['Microsoft Guy', 'Google UK English Male', 'Daniel', 'David'],
    greeting: "Give me a PGN. Let's see what happened.",
    lead: '',
    quips: {
      brilliant: 'Brilliant. Absolute fireworks.',
      good: 'Good move. Keep the pressure on.',
      interesting: "Interesting. Bold, but let's see.",
      inaccuracy: 'Sloppy. There was a cleaner move.',
      mistake: 'That hurts. Wrong idea.',
      blunder: "Ouch. That's a blunder.",
      quiet: 'On we go.',
    },
  },
  {
    id: 'ilya',
    name: 'Ilya',
    title: 'Dry endgame professor',
    accent: '#334155',
    rate: 0.88,
    pitch: 0.9,
    voiceHints: ['Google UK English Female', 'Microsoft Ryan', 'Daniel', 'Google US English'],
    greeting: "A PGN, please. We'll examine the moves in order.",
    lead: 'Now, ',
    quips: {
      brilliant: 'Brilliant. The engine would approve.',
      good: 'Sound. Nothing flashy, just correct.',
      interesting: 'Unusual. We shall see whether it holds.',
      inaccuracy: 'Imprecise. A small concession.',
      mistake: 'A mistake. The position has shifted.',
      blunder: 'A blunder. The defence collapses.',
      quiet: 'Play on.',
    },
  },
]

export function speakSan(rawSan) {
  const original = String(rawSan ?? '').trim()
  let san = original.replace(/[!?]+$/, '')
  if (!san) return original

  let suffix = ''
  if (san.endsWith('#')) {
    suffix = ', checkmate'
    san = san.slice(0, -1)
  } else if (san.endsWith('+')) {
    suffix = ', check'
    san = san.slice(0, -1)
  }

  if (/^(O-O-O|0-0-0)$/.test(san)) return `castles queenside${suffix}`
  if (/^(O-O|0-0)$/.test(san)) return `castles kingside${suffix}`

  let promotion = ''
  const promo = san.match(/=([QRBN])$/)
  if (promo) {
    promotion = `, promotes to ${PROMO_NAMES[promo[1]]}`
    san = san.slice(0, -2)
  }

  const dest = san.slice(-2)
  if (!/^[a-h][1-8]$/.test(dest)) return original

  if (san.includes('x')) {
    const lead = san[0]
    if (PIECE_NAMES[lead]) return `${PIECE_NAMES[lead]} takes ${dest}${promotion}${suffix}`
    return `${san[0]} pawn takes ${dest}${promotion}${suffix}`
  }

  const lead = san[0]
  if (PIECE_NAMES[lead]) return `${PIECE_NAMES[lead]} to ${dest}${promotion}${suffix}`
  return `pawn to ${dest}${promotion}${suffix}`
}

export function resolveVoice(coach, voices, preferredVoice = '') {
  const list = Array.from(voices ?? [])
  if (list.length === 0) return null
  if (preferredVoice) {
    const picked = list.find((voice) => (voice.voiceURI || voice.name) === preferredVoice)
    if (picked) return picked
  }
  const english = list.filter((voice) => /^en\b/i.test(voice.lang || ''))
  const pool = english.length > 0 ? english : list
  for (const hint of coach.voiceHints ?? []) {
    const needle = hint.toLowerCase()
    const match = pool.find((voice) => (voice.name || '').toLowerCase().includes(needle))
    if (match) return match
  }
  return pool[0] ?? null
}

export function buildNarration(ply, coach, { userSide } = {}) {
  if (ply.comment) return { text: ply.comment, source: 'pgn' }
  const tone = ply.badge?.tone ?? 'quiet'
  const quip = coach.quips[tone] ?? coach.quips.quiet
  const clause = speakSan(ply.san)

  let sentence
  if (userSide === 'w' || userSide === 'b') {
    const subject = ply.color === userSide ? 'you' : 'your opponent'
    const verb = `played ${clause}`
    sentence = coach.lead
      ? `${coach.lead}${subject} ${verb}.`
      : `${subject.charAt(0).toUpperCase()}${subject.slice(1)} ${verb}.`
  } else {
    sentence = coach.lead
      ? `${coach.lead}${clause}.`
      : `${clause.charAt(0).toUpperCase()}${clause.slice(1)}.`
  }
  return { text: `${sentence} ${quip}`, source: 'auto' }
}

export function speak(text, coach, { onEnd, onError, voiceURI } = {}) {
  if (typeof window === 'undefined' || !window.speechSynthesis || typeof window.SpeechSynthesisUtterance !== 'function') {
    return false
  }
  const synth = window.speechSynthesis
  try {
    const voices = synth.getVoices?.() ?? []
    if (voices.length === 0) return false
    synth.cancel()
    const utterance = new window.SpeechSynthesisUtterance(text)
    const voice = resolveVoice(coach, voices, voiceURI)
    if (voice) {
      utterance.voice = voice
      utterance.lang = voice.lang || 'en-US'
    } else {
      utterance.lang = 'en-US'
    }
    utterance.rate = coach.rate
    utterance.pitch = coach.pitch
    let settled = false
    utterance.onend = () => {
      if (settled) return
      settled = true
      onEnd?.()
    }
    utterance.onerror = () => {
      if (settled) return
      settled = true
      onError?.()
    }
    synth.speak(utterance)
    return true
  } catch {
    try { synth.cancel() } catch { /* best effort */ }
    return false
  }
}

export function stopSpeaking() {
  if (typeof window === 'undefined' || !window.speechSynthesis) return
  try { window.speechSynthesis.cancel() } catch { /* best effort */ }
}
