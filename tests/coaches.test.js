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
    'Nxf3+': 'knight takes f3, check',
    'Qh5#': 'queen to h5, checkmate',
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

test('buildNarration speaks PGN prose as written, otherwise natural coach phrasing', () => {
  const mara = COACHES[0]
  const bruno = COACHES[1]
  const base = { moveNumber: 12, color: 'b', san: 'Nxf3+', comment: null, badge: null }
  assert.deepEqual(buildNarration({ ...base, comment: 'A fork.' }, mara), { text: 'A fork.', source: 'pgn' })

  const auto = buildNarration(base, mara)
  assert.equal(auto.source, 'auto')
  assert.equal(auto.text, `Okay, knight takes f3, check. ${mara.quips.quiet}`)
  assert.equal(auto.text.includes('Move 12'), false)
  assert.equal(auto.text.includes('Black:'), false)

  const blunt = buildNarration(base, bruno)
  assert.equal(blunt.text, `Knight takes f3, check. ${bruno.quips.quiet}`)

  const brilliant = buildNarration({ ...base, badge: { tone: 'brilliant' } }, mara)
  assert.ok(brilliant.text.startsWith('Okay, knight takes f3, check. '))
  assert.ok(brilliant.text.endsWith(mara.quips.brilliant))

  // Comments stay verbatim; fallback lines address "you" and "your opponent" by side.
  assert.deepEqual(
    buildNarration({ ...base, comment: 'A fork.' }, mara, { userSide: 'w' }),
    { text: 'A fork.', source: 'pgn' },
  )
  const ilya = COACHES[2]
  assert.equal(
    buildNarration(base, mara, { userSide: 'b' }).text,
    `Okay, you played knight takes f3, check. ${mara.quips.quiet}`,
  )
  assert.equal(
    buildNarration(base, bruno, { userSide: 'w' }).text,
    `Your opponent played knight takes f3, check. ${bruno.quips.quiet}`,
  )
  assert.equal(
    buildNarration(base, ilya, { userSide: 'b' }).text,
    `Now, you played knight takes f3, check. ${ilya.quips.quiet}`,
  )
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

  // An explicitly picked voice wins over coach hints, even if it is not English.
  assert.equal(resolveVoice(coach, voices, 'Thomas').name, 'Thomas')
  assert.equal(resolveVoice(coach, voices, 'Samantha').name, 'Samantha')
  assert.equal(resolveVoice(coach, voices, 'Missing Voice').name, 'Daniel')
})

test('speak reports failure instead of pretending to narrate when the browser API is absent', () => {
  assert.equal(speak('hello', COACHES[0], {}), false)
})
