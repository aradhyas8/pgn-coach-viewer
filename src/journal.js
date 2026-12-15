export const JOURNAL_INTERVALS = [1, 3, 7, 14, 30]

export const ERROR_TAGS = [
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
]

export function dateKey(date = new Date()) {
  const year = String(date.getFullYear()).padStart(4, '0')
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function addDays(date, days) {
  const next = new Date(date)
  next.setDate(next.getDate() + days)
  return next
}

function badgeLabel(badge) {
  if (badge == null) return null
  return typeof badge === 'object' ? (badge.label ?? null) : badge
}

export function makeJournalEntry({
  id,
  game,
  side,
  ply,
  moveNumber,
  color,
  san,
  badge = null,
  fenBefore,
  comment = null,
  tag = ERROR_TAGS[0],
  betterIdea = '',
  rule = '',
  now = new Date(),
}) {
  if (id == null || !String(id).trim()) throw new Error('Missing journal entry id')

  return {
    id,
    game,
    side,
    ply,
    moveNumber,
    color,
    san,
    badge: badgeLabel(badge),
    fenBefore,
    comment,
    tag,
    betterIdea,
    rule,
    createdAt: now.toISOString(),
    stage: 0,
    dueDate: dateKey(addDays(now, JOURNAL_INTERVALS[0])),
    lastReviewedAt: null,
  }
}

export function upsertEntry(entries, entry) {
  const index = entries.findIndex((item) => item.id === entry.id)
  if (index === -1) return [...entries, entry]

  const next = [...entries]
  next[index] = {
    ...entries[index],
    game: entry.game,
    side: entry.side,
    ply: entry.ply,
    moveNumber: entry.moveNumber,
    color: entry.color,
    san: entry.san,
    badge: entry.badge,
    fenBefore: entry.fenBefore,
    comment: entry.comment,
    tag: entry.tag,
    betterIdea: entry.betterIdea,
    rule: entry.rule,
  }
  return next
}

export function dueEntries(entries, today = new Date()) {
  const cutoff = dateKey(today)
  return entries
    .filter((entry) => entry.dueDate <= cutoff)
    .sort(
      (a, b) =>
        a.dueDate.localeCompare(b.dueDate) || String(a.id).localeCompare(String(b.id)),
    )
}

export function reviewEntry(entry, remembered, now = new Date()) {
  const stage = remembered
    ? Math.min((entry.stage ?? 0) + 1, JOURNAL_INTERVALS.length - 1)
    : 0
  return {
    ...entry,
    stage,
    dueDate: dateKey(addDays(now, JOURNAL_INTERVALS[stage])),
    lastReviewedAt: now.toISOString(),
  }
}

export function removeEntry(entries, id) {
  return entries.filter((entry) => entry.id !== id)
}

function markdownText(value) {
  return String(value ?? '').trim()
}

function markdownBullet(label, value) {
  return `- **${label}:**${value ? ` ${value}` : ''}`
}

export function journalToMarkdown(entries, today = new Date()) {
  const lines = [
    '# Blunder Journal',
    '',
    `Generated ${dateKey(today)} · ${entries.length} ${entries.length === 1 ? 'entry' : 'entries'}`,
    '',
  ]

  if (entries.length === 0) {
    lines.push('No entries yet.')
    return lines.join('\n')
  }

  const sorted = [...entries].sort(
    (a, b) =>
      a.dueDate.localeCompare(b.dueDate) ||
      markdownText(a.game).localeCompare(markdownText(b.game)) ||
      a.ply - b.ply,
  )

  const blocks = sorted.map((entry) => {
    const side = entry.side === 'w' ? 'White' : 'Black'
    const moveSuffix = entry.color === 'w' ? '.' : '...'
    const badge = markdownText(entry.badge) || 'none'

    return [
      `## ${markdownText(entry.game)} — ${side} — move ${entry.moveNumber}${moveSuffix} ${markdownText(entry.san)}`,
      markdownBullet('Error tag', markdownText(entry.tag)),
      markdownBullet('Annotator mark', badge),
      markdownBullet('Due', markdownText(entry.dueDate)),
      markdownBullet('Stage', markdownText(entry.stage)),
      `- **FEN before:** \`${markdownText(entry.fenBefore)}\``,
      markdownBullet('What I missed / Better idea', markdownText(entry.betterIdea)),
      markdownBullet('Rule to remember', markdownText(entry.rule)),
      markdownBullet('Game comment', markdownText(entry.comment)),
      '',
      '---',
    ].join('\n')
  })

  return [...lines, blocks.join('\n\n')].join('\n')
}
