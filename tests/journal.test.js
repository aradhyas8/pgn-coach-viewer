import test from 'node:test'
import assert from 'node:assert/strict'
import {
  JOURNAL_INTERVALS,
  ERROR_TAGS,
  dateKey,
  addDays,
  makeJournalEntry,
  upsertEntry,
  dueEntries,
  reviewEntry,
  removeEntry,
  journalToMarkdown,
} from '../src/journal.js'

const NOW = new Date(2026, 11, 15, 12, 0, 0)

function baseEntry(overrides = {}) {
  return makeJournalEntry({
    id: 'entry-1',
    game: 'Test Game',
    side: 'w',
    ply: 11,
    moveNumber: 6,
    color: 'w',
    san: 'Qxf7',
    badge: { label: 'Blunder' },
    fenBefore: 'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5Q2/PPPP1PPP/RNB1K1NR w KQkq - 4 4',
    comment: 'Played too fast.',
    tag: 'Calculation',
    betterIdea: 'Nf3 first.',
    rule: 'Check checks and captures.',
    now: NOW,
    ...overrides,
  })
}

test('exports the review intervals and exact error tags', () => {
  assert.deepEqual(JOURNAL_INTERVALS, [1, 3, 7, 14, 30])
  assert.deepEqual(ERROR_TAGS, [
    'Missed opponent threat',
    'Hanging piece',
    'King safety',
    'Development',
    'Pawn structure',
    'Endgame',
    'Time trouble',
    'Greed',
    'Calculation',
    'Opening',
  ])
})

test('dateKey formats local dates and addDays offsets a new Date', () => {
  const date = new Date(2026, 0, 5, 0, 30, 0)
  const original = date.getTime()

  assert.equal(dateKey(date), '2026-01-05')
  assert.equal(dateKey(new Date(2026, 11, 15, 23, 59, 0)), '2026-12-15')

  const next = addDays(date, 1)
  assert.notEqual(next, date)
  assert.equal(next.getFullYear(), 2026)
  assert.equal(next.getMonth(), 0)
  assert.equal(next.getDate(), 6)
  assert.equal(next.getHours(), 0)
  assert.equal(next.getMinutes(), 30)
  assert.equal(date.getTime(), original)
  assert.equal(dateKey(addDays(new Date(2026, 11, 31, 12), 1)), '2027-01-01')
  assert.equal(dateKey(addDays(new Date(2026, 2, 8, 12), 1)), '2026-03-09')
})

test('makeJournalEntry applies defaults, converts badge labels, and rejects missing ids', () => {
  const entry = makeJournalEntry({
    id: 'g1-11',
    game: 'Test Game',
    side: 'w',
    ply: 11,
    moveNumber: 6,
    color: 'w',
    san: 'Qxf7',
    fenBefore: 'fen-before',
    now: NOW,
  })

  assert.deepEqual(entry, {
    id: 'g1-11',
    game: 'Test Game',
    side: 'w',
    ply: 11,
    moveNumber: 6,
    color: 'w',
    san: 'Qxf7',
    badge: null,
    fenBefore: 'fen-before',
    comment: null,
    tag: 'Missed opponent threat',
    betterIdea: '',
    rule: '',
    createdAt: NOW.toISOString(),
    stage: 0,
    dueDate: '2026-12-16',
    lastReviewedAt: null,
  })

  const newYear = new Date(2026, 11, 31, 12, 0, 0)
  const labelled = baseEntry({ id: 'g2-11', badge: { label: '??' }, now: newYear })
  assert.equal(labelled.badge, '??')
  assert.equal(labelled.createdAt, newYear.toISOString())
  assert.equal(labelled.dueDate, '2027-01-01')

  for (const id of [undefined, null, '', '   ']) {
    assert.throws(() => makeJournalEntry({ id, game: 'Test Game' }), {
      message: 'Missing journal entry id',
    })
  }
})

test('upsertEntry appends new entries and returns a new array', () => {
  const first = baseEntry()
  const second = baseEntry({ id: 'entry-2', game: 'Other Game', now: new Date(2026, 11, 16, 12) })
  const entries = [first]
  const before = structuredClone(entries)

  const result = upsertEntry(entries, second)

  assert.notEqual(result, entries)
  assert.deepEqual(result, [first, second])
  assert.deepEqual(entries, before)
})

test('upsertEntry replaces editable fields but preserves scheduling fields', () => {
  const first = baseEntry()
  const scheduled = reviewEntry(
    reviewEntry(first, true, new Date(2026, 11, 16, 12)),
    true,
    new Date(2026, 11, 19, 12),
  )
  const other = baseEntry({ id: 'entry-2', game: 'Other Game' })
  const entries = [scheduled, other]
  const before = structuredClone(entries)

  const incoming = {
    ...scheduled,
    game: 'Updated Game',
    side: 'b',
    ply: 42,
    moveNumber: 21,
    color: 'b',
    san: 'Nf6??',
    badge: 'Mistake',
    fenBefore: 'updated-fen',
    comment: 'Updated comment',
    tag: 'Opening',
    betterIdea: 'e5',
    rule: 'Fight for the centre.',
    createdAt: '1999-01-01T00:00:00.000Z',
    stage: 99,
    dueDate: '2099-01-01',
    lastReviewedAt: 'ignored',
  }

  const result = upsertEntry(entries, incoming)

  assert.notEqual(result, entries)
  assert.equal(result.length, 2)
  assert.notEqual(result[0], scheduled)
  assert.deepEqual(result[0], {
    ...incoming,
    createdAt: scheduled.createdAt,
    stage: scheduled.stage,
    dueDate: scheduled.dueDate,
    lastReviewedAt: scheduled.lastReviewedAt,
  })
  assert.deepEqual(result[1], other)
  assert.deepEqual(entries, before)
})

test('dueEntries filters by local today and sorts by due date then id', () => {
  const today = new Date(2026, 11, 15, 0, 5, 0)
  const entries = [
    { ...baseEntry({ id: 'later', now: new Date(2026, 11, 20, 12) }), dueDate: '2026-12-20' },
    { ...baseEntry({ id: 'b', game: 'Game B' }), dueDate: '2026-12-15' },
    { ...baseEntry({ id: 'a', game: 'Game A' }), dueDate: '2026-12-15' },
    { ...baseEntry({ id: 'earlier', game: 'Game C' }), dueDate: '2026-12-11' },
  ]
  const before = structuredClone(entries)

  const due = dueEntries(entries, today)

  assert.notEqual(due, entries)
  assert.deepEqual(due.map((entry) => entry.id), ['earlier', 'a', 'b'])
  assert.deepEqual(entries, before)
})

test('reviewEntry advances stages on success and schedules the new interval', () => {
  const now = new Date(2026, 11, 20, 12, 0, 0)
  const steps = [
    { stage: 1, dueDate: '2026-12-23' },
    { stage: 2, dueDate: '2026-12-27' },
    { stage: 3, dueDate: '2027-01-03' },
    { stage: 4, dueDate: '2027-01-19' },
    { stage: 4, dueDate: '2027-01-19' },
  ]
  let entry = baseEntry()

  for (const step of steps) {
    const before = structuredClone(entry)
    const reviewed = reviewEntry(entry, true, now)

    assert.notEqual(reviewed, entry)
    assert.deepEqual(reviewed, {
      ...entry,
      stage: step.stage,
      dueDate: step.dueDate,
      lastReviewedAt: now.toISOString(),
    })
    assert.deepEqual(entry, before)
    entry = reviewed
  }
})

test('reviewEntry resets a missed entry to stage 0 and due tomorrow', () => {
  const missed = {
    ...baseEntry(),
    stage: 3,
    dueDate: '2027-01-10',
    lastReviewedAt: '2026-12-01T00:00:00.000Z',
  }
  const now = new Date(2026, 11, 31, 12, 0, 0)
  const before = structuredClone(missed)

  const reviewed = reviewEntry(missed, false, now)

  assert.notEqual(reviewed, missed)
  assert.deepEqual(reviewed, {
    ...missed,
    stage: 0,
    dueDate: '2027-01-01',
    lastReviewedAt: now.toISOString(),
  })
  assert.deepEqual(missed, before)
})

test('removeEntry returns a new array without the matching id', () => {
  const first = baseEntry()
  const second = baseEntry({ id: 'entry-2', game: 'Other Game' })
  const third = baseEntry({ id: 'entry-3', game: 'Third Game' })
  const entries = [first, second, third]
  const before = structuredClone(entries)

  const result = removeEntry(entries, 'entry-2')

  assert.notEqual(result, entries)
  assert.deepEqual(result, [first, third])
  assert.deepEqual(entries, before)

  const unchanged = removeEntry(entries, 'missing')
  assert.notEqual(unchanged, entries)
  assert.deepEqual(unchanged, [first, second, third])
})

test('journalToMarkdown renders sorted entries, fields, separators, and an empty state', () => {
  const early = {
    ...baseEntry({
      id: 'early',
      game: 'Beta Game',
      side: 'w',
      ply: 11,
      moveNumber: 6,
      color: 'w',
      san: 'Qxf7',
      badge: { label: '??' },
      fenBefore: 'fen-one',
      comment: '  Played too fast.\nSecond line.  ',
      tag: 'Calculation',
      betterIdea: '  Nf3 first.  ',
      rule: '  Check checks and captures.  ',
    }),
    stage: 2,
    dueDate: '2026-12-16',
  }
  const sameGameEarly = {
    ...baseEntry({
      id: 'same-game-early',
      game: 'Alpha Game',
      side: 'b',
      ply: 7,
      moveNumber: 4,
      color: 'b',
      san: 'Nf6',
      badge: '?!',
      fenBefore: 'fen-two',
      comment: null,
      tag: 'Development',
      betterIdea: '',
      rule: '',
    }),
    dueDate: '2026-12-17',
  }
  const sameGameLate = {
    ...baseEntry({
      id: 'same-game-late',
      game: 'Alpha Game',
      side: 'w',
      ply: 20,
      moveNumber: 10,
      color: 'w',
      san: 'Qh5',
      badge: null,
      fenBefore: 'fen-three',
      comment: null,
      tag: 'Opening',
    }),
    dueDate: '2026-12-17',
  }
  const gamma = {
    ...baseEntry({
      id: 'gamma',
      game: 'Gamma Game',
      side: 'b',
      ply: 30,
      moveNumber: 15,
      color: 'b',
      san: 'Qh4',
      badge: null,
      fenBefore: 'fen-four',
      comment: null,
      tag: 'King safety',
    }),
    dueDate: '2026-12-17',
  }
  const entries = [gamma, sameGameLate, early, sameGameEarly]
  const before = structuredClone(entries)

  const markdown = journalToMarkdown(entries, new Date(2026, 11, 15, 12, 0, 0))

  assert.ok(markdown.startsWith('# Blunder Journal\n\nGenerated 2026-12-15 · 4 entries\n\n'))
  const headings = [...markdown.matchAll(/^## .+$/gm)].map((match) => match[0])
  assert.deepEqual(headings, [
    '## Beta Game — White — move 6. Qxf7',
    '## Alpha Game — Black — move 4... Nf6',
    '## Alpha Game — White — move 10. Qh5',
    '## Gamma Game — Black — move 15... Qh4',
  ])
  assert.ok(
    markdown.includes(
      [
        '## Beta Game — White — move 6. Qxf7',
        '- **Error tag:** Calculation',
        '- **Annotator mark:** ??',
        '- **Due:** 2026-12-16',
        '- **Stage:** 2',
        '- **FEN before:** `fen-one`',
        '- **What I missed / Better idea:** Nf3 first.',
        '- **Rule to remember:** Check checks and captures.',
        '- **Game comment:** Played too fast.\nSecond line.',
        '',
        '---',
        '',
        '## Alpha Game — Black — move 4... Nf6',
      ].join('\n'),
    ),
  )
  assert.ok(
    markdown.includes(
      [
        '- **Error tag:** Development',
        '- **Annotator mark:** ?!',
        '- **Due:** 2026-12-17',
        '- **Stage:** 0',
        '- **FEN before:** `fen-two`',
        '- **What I missed / Better idea:**',
        '- **Rule to remember:**',
        '- **Game comment:**',
        '',
        '---',
      ].join('\n'),
    ),
  )
  assert.ok(
    markdown.includes(
      [
        '## Gamma Game — Black — move 15... Qh4',
        '- **Error tag:** King safety',
        '- **Annotator mark:** none',
        '- **Due:** 2026-12-17',
        '- **Stage:** 0',
        '- **FEN before:** `fen-four`',
      ].join('\n'),
    ),
  )
  assert.deepEqual(entries, before)

  const empty = journalToMarkdown([], new Date(2026, 11, 15, 12, 0, 0))
  assert.equal(
    empty,
    '# Blunder Journal\n\nGenerated 2026-12-15 · 0 entries\n\nNo entries yet.',
  )
})
