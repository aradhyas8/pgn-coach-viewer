import './styles.css'
import { buildGames, formatPgnError } from './model.js'
import { COACHES, buildNarration, speak, stopSpeaking } from './coaches.js'
import { START_FEN, createBoard } from './board.js'
import { SAMPLE_PGN } from './sample.js'
import { resolveIdentity } from './identity.js'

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
  replayBtn: $('replay-btn'),
  moves: $('moves'),
  movesEmpty: $('moves-empty'),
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
    }))
  } catch {
    // Ignore storage failures.
  }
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
  ui.coachCard.style.setProperty('--coach-accent', coach.accent)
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
  const atStart = state.current <= -1
  const atEnd = !hasGame || state.current >= state.game.plies.length - 1
  ui.btnFirst.disabled = !hasGame || atStart
  ui.btnPrev.disabled = !hasGame || atStart
  ui.btnNext.disabled = !hasGame || atEnd
  ui.btnLast.disabled = !hasGame || atEnd
  ui.btnPlay.disabled = !hasGame
  ui.btnPlay.classList.toggle('is-playing', state.autoplaying)
  ui.btnPlay.setAttribute('aria-label', state.autoplaying ? 'Pause review' : 'Play review')
  ui.btnPlay.title = state.autoplaying ? 'Pause review (Space)' : 'Play review (Space)'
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

/* ---------- Rendering ---------- */

function currentNarration() {
  if (!state.game || state.current < 0) {
    if (state.game?.gameComment) return { text: state.game.gameComment, source: 'game' }
    return { text: state.coach.greeting, source: 'greeting' }
  }
  return buildNarration(state.game.plies[state.current], state.coach, { userSide: state.identity.side })
}

function setBubble({ label, badge, text, noteKind, mood, moodTone }) {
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
}

function render() {
  const game = state.game

  if (!game || state.current < 0) {
    const startFen = game?.startFen ?? START_FEN
    const side = startFen.split(' ')[1] === 'b' ? 'Black' : 'White'
    board.show(startFen, null)
    ui.board.setAttribute('aria-label', 'Chess board at the starting position')
    ui.moveOwner.hidden = true
    ui.moveOwner.textContent = ''
    delete ui.moveOwner.dataset.owner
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
    const narration = buildNarration(ply, state.coach, { userSide: state.identity.side })
    const isMine = ply.color === state.identity.side
    ui.moveOwner.hidden = false
    ui.moveOwner.textContent = isMine ? 'Your move' : 'Opponent move'
    ui.moveOwner.dataset.owner = isMine ? 'you' : 'opponent'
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
  }

  syncTransport()
  updateMoveList()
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
    ui.movesEmpty.hidden = false
    return
  }
  ui.movesEmpty.hidden = true

  const rows = []
  state.game.plies.forEach((ply, index) => {
    const last = rows[rows.length - 1]
    if (ply.color === 'w') {
      rows.push({ moveNumber: ply.moveNumber, w: { ply, index }, b: null })
    } else if (last && last.moveNumber === ply.moveNumber && !last.b) {
      last.b = { ply, index }
    } else {
      rows.push({ moveNumber: ply.moveNumber, w: null, b: { ply, index } })
    }
  })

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

function goTo(index, { fromAutoplay = false } = {}) {
  if (!state.game) return
  const last = state.game.plies.length - 1
  const clamped = Math.max(-1, Math.min(last, index))
  if (!fromAutoplay) pauseAutoplay()
  state.current = clamped
  render()
  if (!fromAutoplay && state.soundOn) speakCurrent()
}

function stepBy(delta) {
  if (!state.game) return
  goTo(state.current + delta)
}

function togglePlay() {
  if (!state.game) return
  if (state.autoplaying) {
    pauseAutoplay()
    return
  }
  if (state.current >= state.game.plies.length - 1) {
    state.current = -1
    render()
  }
  state.autoplaying = true
  const token = ++state.runId
  syncTransport()
  autoplayNext(token)
}

function autoplayNext(token) {
  if (token !== state.runId || !state.autoplaying || !state.game) return
  const last = state.game.plies.length - 1
  if (state.current >= last) {
    state.autoplaying = false
    state.runId += 1
    clearAutoplayTimers()
    ui.coachCard.classList.remove('is-speaking')
    syncTransport()
    return
  }

  goTo(state.current + 1, { fromAutoplay: true })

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

function loadPgn(text, { paste = false } = {}) {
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
    refreshIdentity()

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
  if (!ui.settingsDialog.open) ui.settingsDialog.showModal()
  ui.identityUsername.focus()
}

function closeSettingsDialog() {
  if (ui.settingsDialog.open) ui.settingsDialog.close()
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
ui.settingsDialog.addEventListener('click', (event) => {
  if (event.target === ui.settingsDialog) closeSettingsDialog()
})
for (const input of ui.youModeInputs) {
  input.addEventListener('change', () => {
    if (!input.checked) return
    state.youMode = input.value
    saveSettings()
    refreshIdentity()
    render()
  })
}
ui.identityUsername.addEventListener('input', () => {
  state.username = ui.identityUsername.value
  saveSettings()
  refreshIdentity()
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
  }
  const ok = speakCurrent()
  if (!ok) ui.voiceHint.textContent = 'No voice available right now — narration will use the reading-pace fallback.'
})

ui.btnFirst.addEventListener('click', () => {
  if (state.game) goTo(-1)
})
ui.btnPrev.addEventListener('click', () => stepBy(-1))
ui.btnPlay.addEventListener('click', togglePlay)
ui.btnNext.addEventListener('click', () => stepBy(1))
ui.btnLast.addEventListener('click', () => {
  if (state.game) goTo(state.game.plies.length - 1)
})

ui.moves.addEventListener('click', (event) => {
  const target = event.target instanceof Element ? event.target.closest('.move-btn[data-index]') : null
  if (!target) return
  goTo(Number(target.dataset.index))
})

window.addEventListener('keydown', (event) => {
  if (event.ctrlKey || event.metaKey || event.altKey) return
  if (ui.pgnDialog.open || ui.settingsDialog.open) return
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
    if (state.game) goTo(state.game.plies.length - 1)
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
refreshIdentity()
syncCoachUI()
syncSoundUI()
syncVoiceAvailability()
renderMoves()
render()
