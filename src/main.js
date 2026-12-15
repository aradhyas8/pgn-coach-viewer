import './styles.css'
import { buildGames, formatPgnError, isKeyMoment } from './model.js'
import { COACHES, buildNarration, speak, stopSpeaking } from './coaches.js'
import { START_FEN, createBoard } from './board.js'
import { SAMPLE_PGN } from './sample.js'
import { resolveIdentity } from './identity.js'
import {
  ERROR_TAGS,
  dueEntries,
  journalToMarkdown,
  makeJournalEntry,
  removeEntry,
  reviewEntry,
  upsertEntry,
} from './journal.js'

const $ = (id) => document.getElementById(id)

const ui = {
  board: $('board'),
  emptyState: $('empty-state'),
  emptyOpen: $('empty-open'),
  emptyPaste: $('empty-paste'),
  emptySample: $('empty-sample'),
  btnFirst: $('btn-first'),
  btnPrev: $('btn-prev'),
  btnPlay: $('btn-play'),
  btnNext: $('btn-next'),
  btnLast: $('btn-last'),
  statusLine: $('status-line'),
  coachCard: $('coach-card'),
  coachName: $('coach-name'),
  coachTitle: $('coach-title'),
  coachMood: $('coach-mood'),
  soundToggle: $('sound-toggle'),
  moveLabel: $('move-label'),
  moveBadge: $('move-badge'),
  speechBubble: $('speech-bubble'),
  noteKind: $('note-kind'),
  voiceNote: $('voice-note'),
  bubbleFoot: $('bubble-foot'),
  journalSaveBtn: $('journal-save-btn'),
  predictionActions: $('prediction-actions'),
  revealBtn: $('reveal-btn'),
  gradeActions: $('grade-actions'),
  gradeGot: $('grade-got'),
  gradeMissed: $('grade-missed'),
  gradeResult: $('grade-result'),
  variationPanel: $('variation-panel'),
  variationBack: $('variation-back'),
  variationChips: $('variation-chips'),
  replayBtn: $('replay-btn'),
  reviewTabs: [...document.querySelectorAll('.review-tab')],
  countAll: $('count-all'),
  countKey: $('count-key'),
  countMine: $('count-mine'),
  challengeToggle: $('challenge-toggle'),
  moves: $('moves'),
  movesEmpty: $('moves-empty'),
  gameSummary: $('game-summary'),
  summarySide: $('summary-side'),
  summaryMatchup: $('summary-matchup'),
  summaryTable: $('summary-table'),
  summaryPredict: $('summary-predict'),
  journalOpenBtn: $('journal-open-btn'),
  journalDueBadge: $('journal-due-badge'),
  journalEntryDialog: $('journal-entry-dialog'),
  journalEntryContext: $('journal-entry-context'),
  journalTag: $('journal-tag'),
  journalBetter: $('journal-better'),
  journalRule: $('journal-rule'),
  journalEntryCancel: $('journal-entry-cancel'),
  journalEntrySave: $('journal-entry-save'),
  journalDialog: $('journal-dialog'),
  journalExportBtn: $('journal-export-btn'),
  journalDueList: $('journal-due-list'),
  journalAllList: $('journal-all-list'),
  journalClose: $('journal-close'),
  gameMeta: $('game-meta'),
  openPgnBtn: $('open-pgn-btn'),
  pastePgnBtn: $('paste-pgn-btn'),
  sampleBtn: $('sample-btn'),
  coachSelect: $('coach-select'),
  flipBtn: $('flip-btn'),
  settingsBtn: $('settings-btn'),
  identityChip: $('identity-chip'),
  moveOwner: $('move-owner'),
  settingsDialog: $('settings-dialog'),
  youModeInputs: [...document.querySelectorAll('input[name="you-mode"]')],
  identityUsername: $('identity-username'),
  identityPreview: $('identity-preview'),
  voiceSelect: $('voice-select'),
  voiceTestBtn: $('voice-test-btn'),
  voiceHint: $('voice-hint'),
  forgetPgnBtn: $('forget-pgn-btn'),
  settingsDone: $('settings-done'),
  pgnFileInput: $('pgn-file-input'),
  banner: $('banner'),
  bannerText: $('banner-text'),
  bannerClose: $('banner-close'),
  pgnDialog: $('pgn-dialog'),
  pgnTextarea: $('pgn-textarea'),
  pasteError: $('paste-error'),
  pasteLoad: $('paste-load'),
  pasteCancel: $('paste-cancel'),
  dropOverlay: $('drop-overlay'),
}

// Studio accent lighting per coach. `rgb` feeds CSS rgba(var(--coach-rgb), a) glows.
const COACH_THEMES = {
  mara: { accent: '#5EEAD4', rgb: '94, 234, 212' },
  bruno: { accent: '#FFA45C', rgb: '255, 164, 92' },
  ilya: { accent: '#A5B4FC', rgb: '165, 180, 252' },
}
const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')
const runningPulses = new WeakMap()

function pulse(el, keyframes, options = {}) {
  if (!el || reducedMotion?.matches || typeof el.animate !== 'function') return
  runningPulses.get(el)?.cancel()
  runningPulses.set(el, el.animate(keyframes, { duration: 220, easing: 'cubic-bezier(.2,.8,.2,1)', ...options }))
}

const SIDE_NAME = { w: 'White', b: 'Black' }
const MOODS = {
  brilliant: 'Delighted',
  good: 'Pleased',
  interesting: '…interesting',
  inaccuracy: 'Careful.',
  mistake: 'Hmm.',
  blunder: 'Ouch.',
  quiet: 'Following along',
  ready: 'Ready',
}

const STORAGE_KEY = 'pgnCoach.settings.v1'
const JOURNAL_KEY = 'pgnCoach.journal.v1'
const SAVED_GAME_KEY = 'pgnCoach.savedGame.v1'
const SUMMARY_MARKS = [
  { tone: 'blunder', symbol: '??', label: 'Blunder' },
  { tone: 'mistake', symbol: '?', label: 'Mistake' },
  { tone: 'inaccuracy', symbol: '?!', label: 'Inaccuracy' },
  { tone: 'brilliant', symbol: '!!', label: 'Brilliant' },
]

const state = {
  game: null,
  current: -1,
  coach: COACHES[0],
  soundOn: true,
  autoplaying: false,
  runId: 0,
  autoplayTimer: null,
  watchdogTimer: null,
  bannerTimer: null,
  speechId: 0,
  youMode: 'auto',
  username: '',
  voiceURI: '',
  identity: { side: 'w', source: 'default' },
  filter: 'all',
  queue: [],
  challenge: false,
  prediction: null,
  grades: new Map(),
  variation: null,
  journal: [],
  journalDraft: null,
  pgnText: '',
  saveEnabled: true,
}

const board = createBoard(ui.board, START_FEN)

/* ---------- Saved settings, identity and voice choices ---------- */

function loadSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null')
    if (!saved || typeof saved !== 'object') return
    if (saved.youMode === 'auto' || saved.youMode === 'w' || saved.youMode === 'b') state.youMode = saved.youMode
    if (typeof saved.username === 'string') state.username = saved.username
    if (typeof saved.voiceURI === 'string') state.voiceURI = saved.voiceURI
    if (typeof saved.challenge === 'boolean') state.challenge = saved.challenge
    if (typeof saved.soundOn === 'boolean') state.soundOn = saved.soundOn
  } catch {
    // Storage can be unavailable in private modes; defaults still work.
  }
}

function saveSettings() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
      youMode: state.youMode,
      username: state.username,
      voiceURI: state.voiceURI,
      challenge: state.challenge,
      soundOn: state.soundOn,
    }))
  } catch {
    // Ignore storage failures.
  }
}

function loadJournal() {
  try {
    const saved = JSON.parse(localStorage.getItem(JOURNAL_KEY) || '[]')
    state.journal = Array.isArray(saved) ? saved : []
  } catch {
    state.journal = []
  }
}

function saveJournal() {
  try {
    localStorage.setItem(JOURNAL_KEY, JSON.stringify(state.journal))
  } catch {
    // Ignore storage failures.
  }
}

function readSavedGame() {
  try {
    const saved = JSON.parse(localStorage.getItem(SAVED_GAME_KEY) || 'null')
    if (saved && typeof saved.pgn === 'string' && saved.pgn.trim()) return saved
  } catch {
    // Corrupt saved data falls through to null.
  }
  return null
}

function clearSavedGame() {
  try {
    localStorage.removeItem(SAVED_GAME_KEY)
  } catch {
    // Ignore storage failures.
  }
}

function persistSavedGame() {
  if (!state.saveEnabled || !state.pgnText) return
  try {
    localStorage.setItem(SAVED_GAME_KEY, JSON.stringify({ pgn: state.pgnText, current: state.current }))
  } catch {
    // Storage can be full or blocked; the current session still works.
  }
}

function restoreSavedGame() {
  const saved = readSavedGame()
  if (!saved) return
  const restored = loadPgn(saved.pgn, { restored: true, restoreCurrent: saved.current })
  if (!restored) clearSavedGame()
}

function refreshIdentity() {
  state.identity = resolveIdentity({
    mode: state.youMode,
    username: state.username,
    headers: state.game?.headers ?? {},
  })
  syncIdentityUI()
}

function syncIdentityUI() {
  const side = SIDE_NAME[state.identity.side]
  ui.identityChip.textContent = `You: ${side}`
  ui.settingsBtn.title = `You're ${side} — side & coach voice settings`
  ui.settingsBtn.setAttribute('aria-label', `Coach settings. Currently you are ${side}.`)
  for (const input of ui.youModeInputs) input.checked = input.value === state.youMode
  if (document.activeElement !== ui.identityUsername) ui.identityUsername.value = state.username
  updateIdentityPreview()
}

function updateIdentityPreview() {
  const side = SIDE_NAME[state.identity.side]
  const handle = state.username.trim().replace(/^@+/, '')
  let message
  let tone = ''

  if (!state.game) {
    if (state.youMode === 'auto') {
      message = handle
        ? `We'll match “${handle}” against White and Black in the PGN.`
        : 'No username yet — Auto falls back to White until a username matches.'
    } else {
      message = `You'll be shown as ${side} in every game.`
    }
  } else {
    const { headers } = state.game
    const opponentName = state.identity.side === 'w' ? headers.Black || 'Black' : headers.White || 'White'
    if (state.identity.source === 'username') {
      message = `Matched “${handle}” — you're ${side} vs ${opponentName}.`
      tone = 'ok'
    } else if (state.identity.source === 'manual') {
      message = `You're ${side} vs ${opponentName}.`
    } else if (state.identity.source === 'unmatched') {
      message = `“${handle}” isn't in the White or Black headers for this game — showing you as ${side} vs ${opponentName}. Pick a side or fix the username.`
      tone = 'warn'
    } else {
      message = `No username yet — showing you as ${side} vs ${opponentName}.`
    }
  }
  ui.identityPreview.textContent = message
  if (tone) ui.identityPreview.dataset.state = tone
  else delete ui.identityPreview.dataset.state
}

function populateVoiceOptions(voices = window.speechSynthesis?.getVoices?.() ?? []) {
  const sorted = [...voices].sort(
    (a, b) => (a.lang || '').localeCompare(b.lang || '') || (a.name || '').localeCompare(b.name || ''),
  )
  const options = [new Option('Automatic (best match per coach)', '')]
  for (const voice of sorted) {
    options.push(new Option(`${voice.name} (${voice.lang || 'voice'})`, voice.voiceURI || voice.name))
  }
  ui.voiceSelect.replaceChildren(...options)
  const hasSaved = sorted.some((voice) => (voice.voiceURI || voice.name) === state.voiceURI)
  ui.voiceSelect.value = hasSaved ? state.voiceURI : ''
  ui.voiceSelect.disabled = sorted.length === 0
  ui.voiceTestBtn.disabled = sorted.length === 0
  ui.voiceHint.textContent = sorted.length === 0
    ? 'No system voices found in this browser — narration will use the reading-pace fallback.'
    : 'Uses voices installed on this device. Each coach keeps their own pace and pitch.'
}

/* ---------- UI sync ---------- */

function syncCoachUI() {
  const { coach } = state
  const theme = COACH_THEMES[coach.id] ?? { accent: coach.accent, rgb: '94, 234, 212' }
  ui.coachCard.style.setProperty('--coach-accent', theme.accent)
  ui.coachCard.dataset.coach = coach.id
  document.documentElement.style.setProperty('--coach-accent', theme.accent)
  document.documentElement.style.setProperty('--coach-rgb', theme.rgb)
  ui.coachName.textContent = coach.name
  ui.coachTitle.textContent = coach.title
  ui.coachSelect.value = coach.id
  for (const avatar of document.querySelectorAll('[data-avatar]')) {
    avatar.hidden = avatar.dataset.avatar !== coach.id
  }
}

function syncSoundUI() {
  ui.soundToggle.setAttribute('aria-pressed', String(state.soundOn))
  ui.soundToggle.setAttribute('aria-label', 'Coach audio')
  ui.soundToggle.title = state.soundOn ? 'Coach audio on' : 'Coach audio muted'
}

function syncTransport() {
  const hasGame = Boolean(state.game)
  const queue = state.queue
  const inVariation = Boolean(state.variation)
  const pendingPredict = Boolean(!inVariation && hasGame && state.prediction && !state.prediction.revealed)
  let firstDisabled = true
  let prevDisabled = true
  let nextDisabled = true
  let lastDisabled = true
  let playDisabled = true

  if (hasGame && inVariation) {
    const line = state.game.plies[state.variation.baseIndex]?.variations?.[state.variation.variationIndex]
    const lastStep = Math.max(0, (line?.plies.length ?? 1) - 1)
    firstDisabled = false
    prevDisabled = false
    nextDisabled = state.variation.step >= lastStep
    lastDisabled = false
    playDisabled = true
  } else if (hasGame && queue.length > 0) {
    firstDisabled = state.current <= -1
    prevDisabled = state.current <= -1
    nextDisabled = nextQueueIndexAfter(state.current) == null
    lastDisabled = state.current === queue[queue.length - 1]
    playDisabled = false
  }

  if (pendingPredict) {
    nextDisabled = false
    playDisabled = false
  }

  ui.btnFirst.disabled = firstDisabled
  ui.btnPrev.disabled = prevDisabled
  ui.btnNext.disabled = nextDisabled
  ui.btnLast.disabled = lastDisabled
  ui.btnPlay.disabled = playDisabled
  ui.btnPlay.classList.toggle('is-playing', state.autoplaying)
  ui.btnPlay.setAttribute('aria-label', pendingPredict ? 'Reveal move' : state.autoplaying ? 'Pause review' : 'Play review')
  ui.btnPlay.title = pendingPredict
    ? 'Reveal move (Space)'
    : state.autoplaying
      ? 'Pause review (Space)'
      : 'Play review (Space)'
}

function showVoiceNote(show) {
  ui.voiceNote.hidden = !show
}

function syncVoiceAvailability() {
  const synth = window.speechSynthesis
  const voices = synth?.getVoices?.() ?? []
  const ready = Boolean(
    synth &&
    typeof window.SpeechSynthesisUtterance === 'function' &&
    voices.length > 0,
  )
  if (ready) showVoiceNote(false)
  populateVoiceOptions(voices)
}

/* ---------- Review queue, summary, variations, prediction and journal helpers ---------- */

function makeSpan(className, text) {
  const span = document.createElement('span')
  span.className = className
  span.textContent = text
  return span
}

function nextQueueIndexAfter(index, queue = state.queue) {
  return queue.find((candidate) => candidate > index) ?? null
}

function prevQueueIndexBefore(index, queue = state.queue) {
  for (let i = queue.length - 1; i >= 0; i -= 1) {
    if (queue[i] < index) return queue[i]
  }
  return null
}

function currentQueueIndices() {
  const plies = state.game?.plies ?? []
  if (state.filter === 'key') return plies.filter(isKeyMoment).map((ply) => ply.ply - 1)
  if (state.filter === 'mine') return plies.filter((ply) => ply.color === state.identity.side).map((ply) => ply.ply - 1)
  return plies.map((ply) => ply.ply - 1)
}

function updateFilterUI() {
  const plies = state.game?.plies ?? []
  ui.countAll.textContent = String(plies.length)
  ui.countKey.textContent = String(plies.filter(isKeyMoment).length)
  ui.countMine.textContent = String(plies.filter((ply) => ply.color === state.identity.side).length)
  for (const tab of ui.reviewTabs) {
    const active = tab.dataset.filter === state.filter
    tab.classList.toggle('is-active', active)
    tab.setAttribute('aria-pressed', String(active))
  }
  ui.challengeToggle.setAttribute('aria-pressed', String(state.challenge))
  ui.challengeToggle.title = state.challenge
    ? 'Challenge mode on: pause before key moments and ask you to predict the move'
    : 'Pause before key moments and ask you to predict the move'
  if (!state.game) ui.movesEmpty.textContent = 'No moves yet. Load a PGN to see the score sheet.'
  else if (state.queue.length === 0) {
    ui.movesEmpty.textContent = state.filter === 'key'
      ? 'No key moments marked in this PGN.'
      : state.filter === 'mine'
        ? 'No moves for your side in this PGN.'
        : 'No moves found.'
  } else ui.movesEmpty.textContent = ''
  ui.movesEmpty.hidden = Boolean(state.game && state.queue.length > 0)
}

function refreshQueue() {
  state.queue = currentQueueIndices()
  updateFilterUI()
  syncTransport()
}

function currentVariationPly() {
  if (!state.game || !state.variation) return null
  const line = state.game.plies[state.variation.baseIndex]?.variations?.[state.variation.variationIndex]
  return line?.plies?.[state.variation.step] ?? null
}

function predictionPrompt(ply) {
  return ply.color === state.identity.side
    ? 'Your move. What would you play — and what is your opponent threatening?'
    : "Opponent's move. What are they threatening, and how would you answer?"
}

function setOwnerPill(ply) {
  if (!ply) {
    ui.moveOwner.hidden = true
    ui.moveOwner.textContent = ''
    delete ui.moveOwner.dataset.owner
    return
  }
  const isMine = ply.color === state.identity.side
  ui.moveOwner.hidden = false
  ui.moveOwner.textContent = isMine ? 'Your move' : 'Opponent move'
  ui.moveOwner.dataset.owner = isMine ? 'you' : 'opponent'
}

function gameKey() {
  const headers = state.game?.headers ?? {}
  return `${headers.White || 'White'}|${headers.Black || 'Black'}|${headers.Date || ''}`
}

function journalIdForPly(index) {
  const ply = state.game?.plies?.[index]
  if (!ply) return null
  return `${gameKey()}#${ply.ply}:${ply.san}`
}

function journalEntryFor(index) {
  const id = journalIdForPly(index)
  return id ? state.journal.find((entry) => entry.id === id) ?? null : null
}

function renderSummary() {
  const game = state.game
  if (!game) {
    ui.gameSummary.hidden = true
    return
  }
  ui.gameSummary.hidden = false
  const side = state.identity.side
  const oppSide = side === 'w' ? 'b' : 'w'
  const sideName = SIDE_NAME[side]
  const yourName = (side === 'w' ? game.headers.White : game.headers.Black) || sideName
  const oppName = (side === 'w' ? game.headers.Black : game.headers.White) || SIDE_NAME[oppSide]
  ui.summarySide.textContent = `You: ${sideName}`
  ui.summaryMatchup.textContent = `You (${sideName}): ${yourName} · Opponent: ${oppName}`

  const counts = { w: {}, b: {} }
  for (const mark of SUMMARY_MARKS) {
    counts.w[mark.tone] = 0
    counts.b[mark.tone] = 0
  }
  for (const ply of game.plies) {
    const tone = ply.badge?.tone
    if (tone && counts[ply.color] && counts[ply.color][tone] != null) counts[ply.color][tone] += 1
  }

  const frag = document.createDocumentFragment()
  const head = document.createElement('div')
  head.className = 'summary-row is-head'
  head.setAttribute('role', 'row')
  head.append(makeSpan('summary-mark', 'Annotator mark'), makeSpan('num', 'You'), makeSpan('num', 'Opp'))
  frag.append(head)

  for (const mark of SUMMARY_MARKS) {
    const row = document.createElement('div')
    row.className = 'summary-row'
    row.setAttribute('role', 'row')
    const label = document.createElement('span')
    label.className = 'summary-mark'
    const badge = document.createElement('span')
    badge.className = `badge badge--${mark.tone}`
    badge.textContent = mark.symbol
    badge.setAttribute('aria-hidden', 'true')
    label.append(badge, makeSpan('', mark.label))
    const you = counts[side][mark.tone]
    const opp = counts[oppSide][mark.tone]
    row.append(
      label,
      makeSpan(`num${you === 0 ? ' is-zero' : ''}`, String(you)),
      makeSpan(`num${opp === 0 ? ' is-zero' : ''}`, String(opp)),
    )
    frag.append(row)
  }
  ui.summaryTable.replaceChildren(frag)

  if (state.grades.size > 0) {
    const got = [...state.grades.values()].filter((grade) => grade === 'got').length
    ui.summaryPredict.hidden = false
    ui.summaryPredict.textContent = `Predictions spotted: ${got} of ${state.grades.size}.`
  } else {
    ui.summaryPredict.hidden = true
  }

  const due = dueEntries(state.journal).length
  ui.journalDueBadge.hidden = due === 0
  ui.journalDueBadge.textContent = `${due} due`
}

/* ---------- Rendering ---------- */

function currentNarration() {
  if (state.variation) {
    const variationPly = currentVariationPly()
    if (variationPly) return buildNarration(variationPly, state.coach, { userSide: state.identity.side })
  }
  if (!state.game || state.current < 0) {
    if (state.game?.gameComment) return { text: state.game.gameComment, source: 'game' }
    return { text: state.coach.greeting, source: 'greeting' }
  }
  const ply = state.game.plies[state.current]
  if (state.prediction && !state.prediction.revealed) return { text: predictionPrompt(ply), source: 'predict' }
  return buildNarration(ply, state.coach, { userSide: state.identity.side })
}

function setBubble({ label, badge, text, noteKind, mood, moodTone }) {
  const textChanged = ui.speechBubble.textContent !== text
  const labelChanged = ui.moveLabel.textContent !== label
  ui.coachCard.dataset.mood = moodTone
  ui.moveLabel.textContent = label
  if (badge) {
    ui.moveBadge.hidden = false
    ui.moveBadge.className = `badge badge--${badge.tone}`
    ui.moveBadge.textContent = badge.symbol
    ui.moveBadge.title = `Annotator mark: ${badge.label}`
    ui.moveBadge.setAttribute('aria-label', `${badge.label} (annotator mark)`)
  } else {
    ui.moveBadge.hidden = true
    ui.moveBadge.className = 'badge'
    ui.moveBadge.textContent = ''
    ui.moveBadge.removeAttribute('title')
    ui.moveBadge.removeAttribute('aria-label')
  }
  ui.speechBubble.textContent = text
  ui.noteKind.textContent = noteKind
  ui.coachMood.textContent = mood
  ui.coachMood.dataset.tone = moodTone
  if (textChanged) {
    pulse(ui.speechBubble, [
      { opacity: 0, transform: 'translateY(7px)' },
      { opacity: 1, transform: 'translateY(0)' },
    ], { duration: 240 })
  }
  if (labelChanged) {
    pulse(ui.moveLabel, [
      { opacity: 0, transform: 'translateY(-5px)' },
      { opacity: 1, transform: 'translateY(0)' },
    ], { duration: 200 })
  }
}

function renderVariationPanel() {
  const baseIndex = state.variation
    ? state.variation.baseIndex
    : (state.prediction && !state.prediction.revealed ? -1 : state.current)
  const ply = state.game && baseIndex >= 0 ? state.game.plies[baseIndex] : null
  const variations = ply?.variations ?? []

  if (variations.length === 0) {
    ui.variationPanel.hidden = true
    ui.variationBack.hidden = true
    ui.variationChips.replaceChildren()
    return
  }

  ui.variationPanel.hidden = false
  ui.variationBack.hidden = !state.variation
  const frag = document.createDocumentFragment()
  variations.forEach((line, index) => {
    const btn = document.createElement('button')
    btn.type = 'button'
    btn.className = 'variation-chip'
    btn.dataset.variation = String(index)
    btn.textContent = line.label
    const active = Boolean(state.variation && state.variation.variationIndex === index)
    btn.classList.toggle('is-active', active)
    btn.setAttribute('aria-pressed', String(active))
    frag.append(btn)
  })
  ui.variationChips.replaceChildren(frag)
}

function render() {
  const game = state.game
  const variationPly = currentVariationPly()
  const predictionPending = Boolean(!variationPly && game && state.prediction && !state.prediction.revealed)
  let canGrade = false
  let graded = null

  ui.predictionActions.hidden = true
  ui.gradeActions.hidden = true
  ui.bubbleFoot.hidden = false
  ui.moves.classList.remove('is-blind')
  ui.journalSaveBtn.hidden = true

  if (variationPly && game && state.variation) {
    const line = game.plies[state.variation.baseIndex].variations[state.variation.variationIndex]
    board.show(variationPly.fen, { from: variationPly.from, to: variationPly.to })
    ui.board.setAttribute(
      'aria-label',
      `Chess board in alternative line after move ${variationPly.moveNumber}${variationPly.color === 'w' ? '.' : '...'} ${variationPly.san}`,
    )
    setOwnerPill(variationPly)
    const narration = buildNarration(variationPly, state.coach, { userSide: state.identity.side })
    const moodTone = variationPly.badge?.tone ?? 'quiet'
    setBubble({
      label: `Alt ${variationPly.moveNumber}${variationPly.color === 'w' ? '.' : '…'} ${variationPly.san}`,
      badge: variationPly.badge,
      text: narration.text,
      noteKind: narration.source === 'pgn' ? 'PGN annotation' : 'Variation',
      mood: MOODS[moodTone] ?? MOODS.quiet,
      moodTone,
    })
    ui.statusLine.textContent = `Alternative line (${line.label}) — move ${state.variation.step + 1} of ${line.plies.length}`
  } else if (predictionPending) {
    const ply = game.plies[state.prediction.index]
    board.show(ply.fenBefore, null)
    ui.board.setAttribute(
      'aria-label',
      `Chess board before move ${ply.moveNumber}${ply.color === 'w' ? '.' : '...'} — predict first`,
    )
    setOwnerPill(ply)
    setBubble({
      label: 'Predict first',
      badge: null,
      text: predictionPrompt(ply),
      noteKind: 'Challenge',
      mood: 'Think first',
      moodTone: 'ready',
    })
    ui.statusLine.textContent = `Predict first — ${SIDE_NAME[ply.color]} to move`
  } else if (!game || state.current < 0) {
    const startFen = game?.startFen ?? START_FEN
    const side = startFen.split(' ')[1] === 'b' ? 'Black' : 'White'
    board.show(startFen, null)
    ui.board.setAttribute('aria-label', 'Chess board at the starting position')
    setOwnerPill(null)
    setBubble({
      label: 'Starting position',
      badge: null,
      text: game?.gameComment || state.coach.greeting,
      noteKind: game?.gameComment ? 'Game intro' : 'Get started',
      mood: MOODS.ready,
      moodTone: 'ready',
    })
    ui.statusLine.textContent = `Starting position — ${side} to move`
  } else {
    const ply = game.plies[state.current]
    board.show(ply.fen, { from: ply.from, to: ply.to })
    ui.board.setAttribute(
      'aria-label',
      `Chess board after move ${ply.moveNumber}${ply.color === 'w' ? '.' : '...'} ${ply.san}`,
    )
    setOwnerPill(ply)
    const narration = buildNarration(ply, state.coach, { userSide: state.identity.side })
    const moodTone = ply.badge?.tone ?? 'quiet'
    setBubble({
      label: `${ply.moveNumber}${ply.color === 'w' ? '.' : '…'} ${ply.san}`,
      badge: ply.badge,
      text: narration.text,
      noteKind: narration.source === 'pgn' ? 'PGN annotation' : 'Quick note',
      mood: MOODS[moodTone] ?? MOODS.quiet,
      moodTone,
    })
    const nextSide = SIDE_NAME[ply.color === 'w' ? 'b' : 'w']
    ui.statusLine.textContent = ply.san.endsWith('#')
      ? `Checkmate — ${SIDE_NAME[ply.color]} wins`
      : `${SIDE_NAME[ply.color]} played ${ply.san} — ${nextSide} to move`

    const entry = journalEntryFor(state.current)
    ui.journalSaveBtn.hidden = false
    ui.journalSaveBtn.textContent = entry ? 'Edit journal entry' : 'Save to journal'

    if (state.prediction && state.prediction.index === state.current && state.prediction.revealed) {
      canGrade = true
      graded = state.grades.get(state.current) ?? null
    }
  }

  ui.bubbleFoot.hidden = predictionPending
  ui.predictionActions.hidden = !predictionPending
  ui.gradeActions.hidden = !canGrade
  ui.gradeGot.hidden = graded != null
  ui.gradeMissed.hidden = graded != null
  ui.gradeResult.hidden = graded == null
  if (graded) {
    ui.gradeResult.textContent = graded === 'got' ? 'Marked: Got it' : 'Marked: Missed it'
    ui.gradeResult.dataset.grade = graded
  } else {
    delete ui.gradeResult.dataset.grade
  }
  ui.moves.classList.toggle('is-blind', predictionPending)
  ui.moves.inert = predictionPending
  if (predictionPending) ui.moves.setAttribute('aria-hidden', 'true')
  else ui.moves.removeAttribute('aria-hidden')
  if (predictionPending && ui.moves.contains(document.activeElement)) ui.revealBtn.focus()

  renderVariationPanel()
  updateMoveList()
  syncTransport()
  renderSummary()
  persistSavedGame()
}

function makeMoveButton(ply, index) {
  const btn = document.createElement('button')
  btn.type = 'button'
  btn.className = 'move-btn'
  btn.dataset.index = String(index)
  const side = SIDE_NAME[ply.color]
  btn.setAttribute(
    'aria-label',
    `Move ${ply.moveNumber}, ${side}, ${ply.san}${ply.badge ? `, ${ply.badge.label}` : ''}`,
  )

  const san = document.createElement('span')
  san.className = 'san'
  san.textContent = ply.san
  btn.append(san)

  if (ply.badge) {
    const badge = document.createElement('span')
    badge.className = `badge badge--${ply.badge.tone}`
    badge.textContent = ply.badge.symbol
    badge.title = ply.badge.label
    badge.setAttribute('aria-hidden', 'true')
    btn.append(badge)
  }
  return btn
}

function renderMoves() {
  ui.moves.replaceChildren()
  if (!state.game) {
    updateFilterUI()
    return
  }

  const rows = []
  for (const index of state.queue) {
    const ply = state.game.plies[index]
    const last = rows[rows.length - 1]
    if (ply.color === 'w') {
      rows.push({ moveNumber: ply.moveNumber, w: { ply, index }, b: null })
    } else if (last && last.moveNumber === ply.moveNumber && !last.b) {
      last.b = { ply, index }
    } else {
      rows.push({ moveNumber: ply.moveNumber, w: null, b: { ply, index } })
    }
  }

  const frag = document.createDocumentFragment()
  for (const row of rows) {
    const rowEl = document.createElement('div')
    rowEl.className = 'move-row'
    rowEl.setAttribute('role', 'listitem')

    const num = document.createElement('span')
    num.className = 'move-num'
    num.textContent = `${row.moveNumber}.`
    rowEl.append(num)

    if (row.w) {
      rowEl.append(makeMoveButton(row.w.ply, row.w.index))
    } else {
      const empty = document.createElement('span')
      empty.className = 'move-btn move-empty'
      empty.setAttribute('aria-hidden', 'true')
      rowEl.append(empty)
    }

    if (row.b) {
      rowEl.append(makeMoveButton(row.b.ply, row.b.index))
    } else {
      const empty = document.createElement('span')
      empty.className = 'move-btn move-empty'
      empty.setAttribute('aria-hidden', 'true')
      rowEl.append(empty)
    }

    frag.append(rowEl)
  }
  ui.moves.append(frag)
  updateFilterUI()
}

function updateMoveList() {
  for (const btn of ui.moves.querySelectorAll('.move-btn[data-index]')) {
    const idx = Number(btn.dataset.index)
    const isCurrent = idx === state.current
    btn.classList.toggle('is-current', isCurrent)
    btn.classList.toggle('is-visited', idx < state.current)
    if (isCurrent) btn.setAttribute('aria-current', 'true')
    else btn.removeAttribute('aria-current')
  }

  if (state.current < 0) return
  const active = ui.moves.querySelector(`.move-btn[data-index="${state.current}"]`)
  if (!active) return
  const top = active.offsetTop
  const bottom = top + active.offsetHeight
  if (top < ui.moves.scrollTop) {
    ui.moves.scrollTop = Math.max(0, top - 4)
  } else if (bottom > ui.moves.scrollTop + ui.moves.clientHeight) {
    ui.moves.scrollTop = bottom - ui.moves.clientHeight + 4
  }
}

/* ---------- Speech and autoplay ---------- */

function speakCurrent(onEnd, onError) {
  if (!state.soundOn) return false
  const { text } = currentNarration()
  const speechId = ++state.speechId
  ui.coachCard.classList.add('is-speaking')
  const started = speak(text, state.coach, {
    voiceURI: state.voiceURI,
    onEnd: () => {
      if (speechId !== state.speechId) return
      ui.coachCard.classList.remove('is-speaking')
      onEnd?.()
    },
    onError: () => {
      if (speechId !== state.speechId) return
      ui.coachCard.classList.remove('is-speaking')
      showVoiceNote(true)
      onError?.()
    },
  })
  if (!started) {
    ui.coachCard.classList.remove('is-speaking')
    showVoiceNote(true)
    return false
  }
  showVoiceNote(false)
  return true
}

function stopVoice() {
  state.speechId += 1
  stopSpeaking()
  ui.coachCard.classList.remove('is-speaking')
}

function replayCurrent() {
  pauseAutoplay()
  if (!state.soundOn) {
    state.soundOn = true
    syncSoundUI()
    saveSettings()
  }
  speakCurrent()
}

function clearAutoplayTimers() {
  if (state.autoplayTimer != null) {
    clearTimeout(state.autoplayTimer)
    state.autoplayTimer = null
  }
  if (state.watchdogTimer != null) {
    clearTimeout(state.watchdogTimer)
    state.watchdogTimer = null
  }
}

function pauseAutoplay() {
  state.runId += 1
  state.autoplaying = false
  clearAutoplayTimers()
  stopVoice()
  syncTransport()
}

function enterPrediction(index) {
  pauseAutoplay()
  state.variation = null
  state.current = index
  state.prediction = { index, revealed: false }
  render()
}

function revealPrediction() {
  if (!state.prediction || state.prediction.revealed) return
  pauseAutoplay()
  state.prediction.revealed = true
  render()
  if (state.soundOn) speakCurrent()
}

function gradePrediction(grade) {
  if (!state.prediction?.revealed) return
  state.grades.set(state.prediction.index, grade)
  render()
}

function toggleChallenge() {
  pauseAutoplay()
  state.challenge = !state.challenge
  saveSettings()
  updateFilterUI()
  if (!state.challenge && state.prediction && !state.prediction.revealed) {
    state.prediction.revealed = true
    render()
    if (state.soundOn) speakCurrent()
  } else {
    syncTransport()
  }
}

function alignCurrentToQueue() {
  if (!state.game || state.current < 0) return
  if (state.queue.length === 0) {
    state.current = -1
  } else if (!state.queue.includes(state.current)) {
    state.current = state.queue.find((candidate) => candidate > state.current) ?? state.queue[state.queue.length - 1]
  }
}

function setFilter(filter) {
  if (state.filter === filter) return
  pauseAutoplay()
  state.filter = filter
  state.variation = null
  state.prediction = null
  refreshQueue()
  if (state.game) alignCurrentToQueue()
  renderMoves()
  render()
}

function enterVariation(variationIndex) {
  if (!state.game || state.current < 0) return
  const baseIndex = state.variation ? state.variation.baseIndex : state.current
  const line = state.game.plies[baseIndex]?.variations?.[variationIndex]
  if (!line?.plies?.length) return
  pauseAutoplay()
  state.current = baseIndex
  state.prediction = null
  state.variation = { baseIndex, variationIndex, step: 0 }
  render()
  if (state.soundOn) speakCurrent()
}

function exitVariation({ speak = true } = {}) {
  if (!state.variation) return
  pauseAutoplay()
  state.variation = null
  render()
  if (speak && state.soundOn) speakCurrent()
}

function goToLast() {
  if (!state.game) return
  if (state.variation) state.variation = null
  const target = state.queue.length ? state.queue[state.queue.length - 1] : null
  if (target != null) goTo(target)
}

function goTo(index, { fromAutoplay = false } = {}) {
  if (!state.game) return
  const last = state.game.plies.length - 1
  const clamped = Math.max(-1, Math.min(last, index))
  if (!fromAutoplay) pauseAutoplay()
  state.variation = null

  if (clamped >= 0 && state.challenge) {
    const ply = state.game.plies[clamped]
    const alreadyRevealed = state.prediction && state.prediction.index === clamped && state.prediction.revealed
    if (isKeyMoment(ply) && !state.grades.has(clamped) && !alreadyRevealed) {
      enterPrediction(clamped)
      return
    }
  }

  state.prediction = null
  state.current = clamped
  render()
  if (!fromAutoplay && state.soundOn) speakCurrent()
}

function stepBy(delta) {
  if (!state.game) return
  if (state.variation) {
    const variation = state.variation
    const line = state.game.plies[variation.baseIndex]?.variations?.[variation.variationIndex]
    if (delta > 0) {
      if (line && variation.step < line.plies.length - 1) {
        pauseAutoplay()
        variation.step += 1
        render()
        if (state.soundOn) speakCurrent()
      }
      return
    }
    pauseAutoplay()
    if (variation.step > 0) {
      variation.step -= 1
      render()
      if (state.soundOn) speakCurrent()
    } else {
      exitVariation()
    }
    return
  }

  if (state.prediction && !state.prediction.revealed) {
    if (delta > 0) {
      revealPrediction()
      return
    }
    state.prediction = null
  }

  if (delta > 0) {
    const next = nextQueueIndexAfter(state.current)
    if (next != null) goTo(next)
  } else {
    const prev = prevQueueIndexBefore(state.current)
    goTo(prev == null ? -1 : prev)
  }
}

function togglePlay() {
  if (!state.game || state.variation) return
  if (state.prediction && !state.prediction.revealed) {
    revealPrediction()
    return
  }
  if (state.autoplaying) {
    pauseAutoplay()
    return
  }
  if (state.queue.length === 0) return
  if (nextQueueIndexAfter(state.current) == null) {
    state.current = -1
    state.prediction = null
    render()
  }
  state.autoplaying = true
  const token = ++state.runId
  syncTransport()
  autoplayNext(token)
}

function autoplayNext(token) {
  if (token !== state.runId || !state.autoplaying || !state.game || state.variation) return
  const next = nextQueueIndexAfter(state.current)
  if (next == null) {
    state.autoplaying = false
    state.runId += 1
    clearAutoplayTimers()
    ui.coachCard.classList.remove('is-speaking')
    syncTransport()
    return
  }

  goTo(next, { fromAutoplay: true })
  if (state.prediction && !state.prediction.revealed) return
  if (state.variation) return

  let settled = false
  const finish = (delay) => {
    if (settled) return
    settled = true
    if (token !== state.runId || !state.autoplaying) return
    clearAutoplayTimers()
    state.autoplayTimer = setTimeout(() => {
      state.autoplayTimer = null
      if (token === state.runId && state.autoplaying) autoplayNext(token)
    }, delay)
  }

  state.watchdogTimer = setTimeout(() => {
    state.watchdogTimer = null
    if (settled || token !== state.runId || !state.autoplaying) return
    ui.coachCard.classList.remove('is-speaking')
    showVoiceNote(true)
    finish(1800)
  }, 8000)

  if (!state.soundOn) {
    finish(1800)
    return
  }

  const started = speakCurrent(
    () => finish(250),
    () => finish(1800),
  )
  if (!started) finish(1800)
}

/* ---------- Banner, paste dialog and loading ---------- */

function hideBanner() {
  if (state.bannerTimer != null) {
    clearTimeout(state.bannerTimer)
    state.bannerTimer = null
  }
  ui.banner.hidden = true
}

function showBanner(message, kind = 'info') {
  if (state.bannerTimer != null) {
    clearTimeout(state.bannerTimer)
    state.bannerTimer = null
  }
  ui.banner.hidden = false
  ui.banner.className = `banner banner--${kind}`
  ui.banner.setAttribute('role', kind === 'error' ? 'alert' : 'status')
  ui.bannerText.textContent = message
  if (kind !== 'error') {
    state.bannerTimer = setTimeout(() => {
      state.bannerTimer = null
      ui.banner.hidden = true
    }, 6000)
  }
}

function clearPasteError() {
  ui.pasteError.hidden = true
  ui.pasteError.textContent = ''
}

function showPasteError(message) {
  ui.pasteError.textContent = message
  ui.pasteError.hidden = false
}

function loadPgn(text, { paste = false, restored = false, restoreCurrent = null } = {}) {
  try {
    const games = buildGames(text)
    const game = games[0]
    if (!game || game.plies.length === 0) {
      const firstError = game?.errors?.[0]
      throw new Error(firstError ? `Stopped at move ${firstError.ply}: invalid move ${firstError.san}.` : 'No moves found in PGN.')
    }

    pauseAutoplay()
    state.game = game
    state.current = -1
    state.filter = 'all'
    state.prediction = null
    state.variation = null
    state.grades = new Map()
    state.journalDraft = null
    state.pgnText = text
    state.saveEnabled = true
    if (Number.isInteger(restoreCurrent) && restoreCurrent >= 0) {
      state.current = Math.min(restoreCurrent, game.plies.length - 1)
    }
    refreshIdentity()
    refreshQueue()

    ui.emptyState.hidden = true
    ui.board.classList.remove('is-dimmed')

    const white = game.headers.White?.trim() || 'White'
    const black = game.headers.Black?.trim() || 'Black'
    const result = game.headers.Result?.trim()
    ui.gameMeta.textContent = [`${white} vs ${black}`, result && result !== '*' ? result : ''].filter(Boolean).join(' · ')
    ui.gameMeta.title = ui.gameMeta.textContent

    renderMoves()
    render()

    const notices = []
    if (games.length > 1) notices.push(`Loaded the first of ${games.length} games — mainline only.`)
    if (game.errors.length > 0) {
      const firstError = game.errors[0]
      notices.push(`Stopped at move ${firstError.ply}: invalid move ${firstError.san}.`)
    }
    if (notices.length > 0) showBanner(notices.join(' '), game.errors.length > 0 ? 'warn' : 'info')
    else hideBanner()

    if (paste) clearPasteError()
    return true
  } catch (error) {
    if (restored) return false
    const message = formatPgnError(error)
    if (paste) showPasteError(message)
    else showBanner(message, 'error')
    return false
  }
}

async function handleFile(file) {
  if (!file) return
  try {
    const text = await file.text()
    loadPgn(text)
  } catch (error) {
    showBanner(`Couldn't read ${file.name || 'file'}: ${formatPgnError(error)}`, 'error')
  }
}

function openPasteDialog() {
  clearPasteError()
  if (!ui.pgnDialog.open) ui.pgnDialog.showModal()
  ui.pgnTextarea.focus()
}

function closePasteDialog() {
  if (ui.pgnDialog.open) ui.pgnDialog.close()
}

function openFilePicker() {
  ui.pgnFileInput.click()
}

function flipBoard() {
  board.flip()
  const flipped = ui.flipBtn.getAttribute('aria-pressed') !== 'true'
  ui.flipBtn.setAttribute('aria-pressed', String(flipped))
  ui.flipBtn.title = flipped ? 'Flip board to White (F)' : 'Flip board (F)'
}

function changeCoach(id) {
  const next = COACHES.find((coach) => coach.id === id) ?? COACHES[0]
  pauseAutoplay()
  state.coach = next
  syncCoachUI()
  render()
  if (state.soundOn) speakCurrent()
}

function toggleSound() {
  pauseAutoplay()
  state.soundOn = !state.soundOn
  syncSoundUI()
  saveSettings()
  if (state.soundOn) {
    speakCurrent()
  } else {
    stopVoice()
    showVoiceNote(false)
  }
}

function openSettingsDialog() {
  pauseAutoplay()
  syncIdentityUI()
  populateVoiceOptions()
  ui.forgetPgnBtn.hidden = !readSavedGame()
  if (!ui.settingsDialog.open) ui.settingsDialog.showModal()
  ui.identityUsername.focus()
}

function closeSettingsDialog() {
  if (ui.settingsDialog.open) ui.settingsDialog.close()
}

function forgetSavedPgn() {
  state.saveEnabled = false
  clearSavedGame()
  ui.forgetPgnBtn.hidden = true
}

/* ---------- Blunder journal ---------- */

function journalMoveLabel(entry) {
  return `${entry.moveNumber}${entry.color === 'w' ? '.' : '…'} ${entry.san}`
}

function journalMeta(entry) {
  return `${entry.game} · ${entry.side === 'w' ? 'You were White' : 'You were Black'}`
}

function openJournalEntryDialog() {
  if (!state.game || state.current < 0 || state.variation) return
  if (state.prediction && !state.prediction.revealed) return
  const ply = state.game.plies[state.current]
  if (!ply) return
  const id = journalIdForPly(state.current)
  const existing = state.journal.find((entry) => entry.id === id) ?? null
  pauseAutoplay()
  state.journalDraft = { index: state.current, id }
  const { headers } = state.game
  const mark = ply.badge ? ` · ${ply.badge.label} (annotator mark)` : ''
  ui.journalEntryContext.textContent =
    `${headers.White || 'White'} vs ${headers.Black || 'Black'} · ${SIDE_NAME[ply.color]} played ${journalMoveLabel(ply)}${mark}`
  ui.journalTag.value = existing?.tag && ERROR_TAGS.includes(existing.tag) ? existing.tag : ERROR_TAGS[0]
  ui.journalBetter.value = existing?.betterIdea ?? ''
  ui.journalRule.value = existing?.rule ?? ''
  if (!ui.journalEntryDialog.open) ui.journalEntryDialog.showModal()
  ui.journalBetter.focus()
}

function closeJournalEntryDialog() {
  state.journalDraft = null
  if (ui.journalEntryDialog.open) ui.journalEntryDialog.close()
}

function saveJournalEntryFromDialog() {
  const draft = state.journalDraft
  if (!draft || !state.game) return
  const ply = state.game.plies[draft.index]
  if (!ply) return
  const { headers } = state.game
  const entry = makeJournalEntry({
    id: draft.id,
    game: `${headers.White || 'White'} vs ${headers.Black || 'Black'}`,
    side: state.identity.side,
    ply: ply.ply,
    moveNumber: ply.moveNumber,
    color: ply.color,
    san: ply.san,
    badge: ply.badge?.label ?? null,
    fenBefore: ply.fenBefore,
    comment: ply.comment,
    tag: ui.journalTag.value,
    betterIdea: ui.journalBetter.value.trim(),
    rule: ui.journalRule.value.trim(),
  })
  state.journal = upsertEntry(state.journal, entry)
  saveJournal()
  closeJournalEntryDialog()
  render()
}

function makeJournalDueCard(entry) {
  const item = document.createElement('div')
  item.className = 'journal-item is-due'

  const top = document.createElement('div')
  top.className = 'journal-item-top'
  top.append(makeSpan('journal-move', journalMoveLabel(entry)), makeSpan('journal-meta', journalMeta(entry)))
  item.append(top)

  const fen = document.createElement('p')
  fen.className = 'journal-fen'
  fen.textContent = `FEN before: ${entry.fenBefore}`
  item.append(fen)

  const details = document.createElement('details')
  details.className = 'journal-answer'
  const summary = document.createElement('summary')
  summary.textContent = 'Show answer'
  details.append(summary)
  const comment = document.createElement('p')
  comment.textContent = `Annotator note: ${entry.comment || 'none'}`
  const better = document.createElement('p')
  better.textContent = `Better idea: ${entry.betterIdea || '—'}`
  const rule = document.createElement('p')
  rule.className = 'journal-rule'
  rule.textContent = `Rule: ${entry.rule || '—'}`
  details.append(comment, better, rule)
  item.append(details)

  const actions = document.createElement('div')
  actions.className = 'journal-item-actions'
  for (const [result, label] of [['got', 'Got it'], ['missed', 'Missed it']]) {
    const btn = document.createElement('button')
    btn.type = 'button'
    btn.className = 'btn btn-ghost btn-sm'
    btn.dataset.review = result
    btn.dataset.id = entry.id
    btn.textContent = label
    actions.append(btn)
  }
  item.append(actions)
  return item
}

function makeJournalAllCard(entry) {
  const item = document.createElement('div')
  item.className = 'journal-item'
  const wrap = document.createElement('div')
  wrap.className = 'journal-all-item'

  const main = document.createElement('div')
  main.className = 'journal-all-main'
  const top = document.createElement('div')
  top.className = 'journal-item-top'
  top.append(makeSpan('journal-move', journalMoveLabel(entry)), makeSpan('journal-meta', journalMeta(entry)))
  const meta = document.createElement('p')
  meta.className = 'journal-meta'
  meta.textContent = `Due ${entry.dueDate} · ${entry.tag}`
  main.append(top, meta)

  if (entry.rule) {
    const rule = document.createElement('p')
    rule.className = 'journal-rule'
    rule.textContent = `Rule: ${entry.rule}`
    main.append(rule)
  }
  if (entry.betterIdea) {
    const better = document.createElement('p')
    better.textContent = `Better idea: ${entry.betterIdea}`
    main.append(better)
  }

  const del = document.createElement('button')
  del.type = 'button'
  del.className = 'btn btn-ghost btn-sm'
  del.dataset.delete = entry.id
  del.setAttribute('aria-label', `Delete journal entry for ${journalMoveLabel(entry)}`)
  del.textContent = 'Delete'

  wrap.append(main, del)
  item.append(wrap)
  return item
}

function renderJournalDialog() {
  const due = dueEntries(state.journal)
  const sorted = [...state.journal].sort(
    (a, b) => a.dueDate.localeCompare(b.dueDate) || a.game.localeCompare(b.game) || a.ply - b.ply,
  )
  ui.journalExportBtn.disabled = state.journal.length === 0

  if (due.length === 0) {
    const empty = document.createElement('p')
    empty.className = 'journal-empty'
    empty.textContent = 'Nothing due today. New entries return tomorrow.'
    ui.journalDueList.replaceChildren(empty)
  } else {
    const frag = document.createDocumentFragment()
    for (const entry of due) frag.append(makeJournalDueCard(entry))
    ui.journalDueList.replaceChildren(frag)
  }

  if (sorted.length === 0) {
    const empty = document.createElement('p')
    empty.className = 'journal-empty'
    empty.textContent = 'No entries yet. Use “Save to journal” on a move to start your journal.'
    ui.journalAllList.replaceChildren(empty)
  } else {
    const frag = document.createDocumentFragment()
    for (const entry of sorted) frag.append(makeJournalAllCard(entry))
    ui.journalAllList.replaceChildren(frag)
  }
}

function openJournalDialog() {
  pauseAutoplay()
  renderJournalDialog()
  if (!ui.journalDialog.open) ui.journalDialog.showModal()
}

function closeJournalDialog() {
  if (ui.journalDialog.open) ui.journalDialog.close()
}

function exportJournal() {
  if (state.journal.length === 0) return
  const markdown = journalToMarkdown(state.journal)
  const blob = new Blob([markdown], { type: 'text/markdown;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = 'chess-blunder-journal.md'
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/* ---------- Wiring ---------- */

ui.openPgnBtn.addEventListener('click', openFilePicker)
ui.emptyOpen.addEventListener('click', openFilePicker)
ui.pgnFileInput.addEventListener('change', () => {
  const file = ui.pgnFileInput.files?.[0]
  ui.pgnFileInput.value = ''
  if (file) handleFile(file)
})

ui.sampleBtn.addEventListener('click', () => loadPgn(SAMPLE_PGN))
ui.emptySample.addEventListener('click', () => loadPgn(SAMPLE_PGN))

ui.pastePgnBtn.addEventListener('click', openPasteDialog)
ui.emptyPaste.addEventListener('click', openPasteDialog)
ui.pasteCancel.addEventListener('click', () => {
  clearPasteError()
  closePasteDialog()
})
ui.pasteLoad.addEventListener('click', () => {
  const ok = loadPgn(ui.pgnTextarea.value, { paste: true })
  if (ok) {
    clearPasteError()
    closePasteDialog()
  }
})
ui.pgnDialog.addEventListener('close', clearPasteError)
ui.pgnDialog.addEventListener('click', (event) => {
  if (event.target === ui.pgnDialog) {
    clearPasteError()
    closePasteDialog()
  }
})

ui.bannerClose.addEventListener('click', hideBanner)
ui.coachSelect.addEventListener('change', () => changeCoach(ui.coachSelect.value))
ui.soundToggle.addEventListener('click', toggleSound)
ui.replayBtn.addEventListener('click', replayCurrent)
ui.flipBtn.addEventListener('click', flipBoard)

ui.settingsBtn.addEventListener('click', openSettingsDialog)
ui.settingsDone.addEventListener('click', closeSettingsDialog)
ui.forgetPgnBtn.addEventListener('click', forgetSavedPgn)
ui.settingsDialog.addEventListener('click', (event) => {
  if (event.target === ui.settingsDialog) closeSettingsDialog()
})
for (const input of ui.youModeInputs) {
  input.addEventListener('change', () => {
    if (!input.checked) return
    state.youMode = input.value
    saveSettings()
    refreshIdentity()
    refreshQueue()
    alignCurrentToQueue()
    renderMoves()
    render()
  })
}
ui.identityUsername.addEventListener('input', () => {
  state.username = ui.identityUsername.value
  saveSettings()
  refreshIdentity()
  refreshQueue()
  alignCurrentToQueue()
  renderMoves()
  render()
})
ui.voiceSelect.addEventListener('change', () => {
  state.voiceURI = ui.voiceSelect.value
  saveSettings()
  ui.voiceHint.textContent = state.voiceURI
    ? 'Your picked voice applies to every coach; each coach keeps their own pace and pitch.'
    : 'Uses voices installed on this device. Each coach keeps their own pace and pitch.'
})
ui.voiceTestBtn.addEventListener('click', () => {
  pauseAutoplay()
  if (!state.soundOn) {
    state.soundOn = true
    syncSoundUI()
    saveSettings()
  }
  const ok = speakCurrent()
  if (!ok) ui.voiceHint.textContent = 'No voice available right now — narration will use the reading-pace fallback.'
})

for (const tab of ui.reviewTabs) {
  tab.addEventListener('click', () => setFilter(tab.dataset.filter))
}
ui.challengeToggle.addEventListener('click', toggleChallenge)
ui.revealBtn.addEventListener('click', revealPrediction)
ui.gradeGot.addEventListener('click', () => gradePrediction('got'))
ui.gradeMissed.addEventListener('click', () => gradePrediction('missed'))

ui.variationChips.addEventListener('click', (event) => {
  const btn = event.target instanceof Element ? event.target.closest('.variation-chip[data-variation]') : null
  if (btn) enterVariation(Number(btn.dataset.variation))
})
ui.variationBack.addEventListener('click', () => exitVariation())

ui.journalSaveBtn.addEventListener('click', openJournalEntryDialog)
ui.journalEntryCancel.addEventListener('click', closeJournalEntryDialog)
ui.journalEntrySave.addEventListener('click', saveJournalEntryFromDialog)
ui.journalEntryDialog.addEventListener('click', (event) => {
  if (event.target === ui.journalEntryDialog) closeJournalEntryDialog()
})
ui.journalOpenBtn.addEventListener('click', openJournalDialog)
ui.journalClose.addEventListener('click', closeJournalDialog)
ui.journalExportBtn.addEventListener('click', exportJournal)
ui.journalDialog.addEventListener('click', (event) => {
  if (event.target === ui.journalDialog) closeJournalDialog()
})
ui.journalDueList.addEventListener('click', (event) => {
  const btn = event.target instanceof Element ? event.target.closest('button[data-review]') : null
  if (!btn) return
  const remembered = btn.dataset.review === 'got'
  state.journal = state.journal.map((entry) => (
    entry.id === btn.dataset.id ? reviewEntry(entry, remembered) : entry
  ))
  saveJournal()
  renderJournalDialog()
  renderSummary()
})
ui.journalAllList.addEventListener('click', (event) => {
  const btn = event.target instanceof Element ? event.target.closest('button[data-delete]') : null
  if (!btn) return
  state.journal = removeEntry(state.journal, btn.dataset.delete)
  saveJournal()
  renderJournalDialog()
  render()
})

ui.btnFirst.addEventListener('click', () => {
  if (state.game) goTo(-1)
})
ui.btnPrev.addEventListener('click', () => stepBy(-1))
ui.btnPlay.addEventListener('click', togglePlay)
ui.btnNext.addEventListener('click', () => stepBy(1))
ui.btnLast.addEventListener('click', goToLast)

ui.moves.addEventListener('click', (event) => {
  if (ui.moves.classList.contains('is-blind')) return
  const target = event.target instanceof Element ? event.target.closest('.move-btn[data-index]') : null
  if (!target) return
  goTo(Number(target.dataset.index))
})

window.addEventListener('keydown', (event) => {
  if (event.ctrlKey || event.metaKey || event.altKey) return
  if (
    ui.pgnDialog.open ||
    ui.settingsDialog.open ||
    ui.journalEntryDialog.open ||
    ui.journalDialog.open
  ) return
  const target = event.target instanceof Element ? event.target : null
  if (target?.closest('input, textarea, select, [contenteditable="true"]')) return

  if (event.key === ' ' || event.key === 'Spacebar') {
    if (target?.closest('button, a')) return
    event.preventDefault()
    togglePlay()
    return
  }
  if (event.key === 'ArrowLeft') {
    event.preventDefault()
    stepBy(-1)
    return
  }
  if (event.key === 'ArrowRight') {
    event.preventDefault()
    stepBy(1)
    return
  }
  if (event.key === 'Home') {
    event.preventDefault()
    if (state.game) goTo(-1)
    return
  }
  if (event.key === 'End') {
    event.preventDefault()
    goToLast()
    return
  }
  if (event.key === 's' || event.key === 'S') {
    event.preventDefault()
    replayCurrent()
    return
  }
  if (event.key === 'f' || event.key === 'F') {
    event.preventDefault()
    flipBoard()
  }
})

function hasFiles(event) {
  const types = event.dataTransfer?.types
  return Boolean(types && Array.from(types).includes('Files'))
}

window.addEventListener('dragenter', (event) => {
  if (!hasFiles(event)) return
  event.preventDefault()
  ui.dropOverlay.hidden = false
})

window.addEventListener('dragover', (event) => {
  if (!hasFiles(event)) return
  event.preventDefault()
  event.dataTransfer.dropEffect = 'copy'
  ui.dropOverlay.hidden = false
})

window.addEventListener('dragleave', (event) => {
  if (event.relatedTarget === null) ui.dropOverlay.hidden = true
})

window.addEventListener('drop', (event) => {
  if (!hasFiles(event) && !event.dataTransfer?.files?.length) return
  event.preventDefault()
  ui.dropOverlay.hidden = true
  const file = event.dataTransfer?.files?.[0]
  if (file) handleFile(file)
})

window.addEventListener('beforeunload', () => {
  stopVoice()
  clearAutoplayTimers()
  window.speechSynthesis?.removeEventListener?.('voiceschanged', syncVoiceAvailability)
})

window.speechSynthesis?.addEventListener?.('voiceschanged', syncVoiceAvailability)

loadSettings()
loadJournal()
for (const tag of ERROR_TAGS) ui.journalTag.append(new Option(tag, tag))
refreshIdentity()
syncCoachUI()
syncSoundUI()
syncVoiceAvailability()
refreshQueue()
renderMoves()
render()
restoreSavedGame()
