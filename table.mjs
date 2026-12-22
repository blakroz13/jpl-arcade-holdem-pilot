import { createCelebrations, createFireworks } from './celebration.mjs'
import { createSession, quickAmount } from './play-session.mjs'
import { cardFace, showdownResult } from './showdown.mjs'
import { createOpponent } from './play-policy.mjs'
import { initialisePicker, paintAvatar } from './opponent-picker.mjs'
import { snapshotMatch } from './player-roster.mjs'
import { initialiseCommentaryPanel } from './commentary-panel.mjs'
import { presentation } from './presentation.mjs'
import { createMatch } from './match.mjs'
import { variantFor } from './variants.mjs'
import { createSaveController } from './save-controller.mjs'
import { preferenceVersion, validateCheckpoint } from './checkpoint.mjs'
import { historyContext } from './arcade-statistics.mjs'
import { createRecordFeed, createStatisticsPanel, netChipLabel, recordLabel, streakLabel } from './statistics-panel.mjs'
import { chipCueFeed, createChipAudio } from './chip-audio.mjs'

const config = { title: 'Heads-Up Poker', nextHandMs: 3000 }
const find = id => document.getElementById(id)
const cueFeed = chipCueFeed()
const chipAudio = createChipAudio({ settings: () => ({
  enabled: find('chip-sounds').checked, muted: find('sound-muted').checked, volume: find('sound-volume').valueAsNumber
}) })
for (const event of ['pointerdown', 'keydown']) {
  document.addEventListener(event, input => { if (input.isTrusted) chipAudio.unlock() })
}
function updateAudio() {
  find('volume-value').value = `${find('sound-volume').value}%`
  chipAudio.update()
}
for (const id of ['chip-sounds', 'sound-muted', 'sound-volume']) find(id).addEventListener('input', updateAudio)
const chips = new Intl.NumberFormat('en-AU')
const fmt = amount => chips.format(amount)
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
const fireworks = createFireworks(find('fireworks'))
const celebrations = createCelebrations({ ...fireworks, reduced: () => reduced.matches })
reduced.addEventListener('change', () => { if (reduced.matches) fireworks.clear() })
const sizing = find('sizing')
const amount = find('amount')
const wager = find('wager')
const actionButtons = [...document.querySelectorAll('[data-action]')]
const presets = [...document.querySelectorAll('[data-fraction]')]
let current, revision
const persistent = window.parent === window
const local = persistent ? createSaveController({ scope: presentation.preview ? 'review' : 'game' }) : null
let activeMatch
let startingMatch = false
let milestoneFor = null
let statisticsFailed = false
const statistics = local ? createStatisticsPanel() : null
const commentary = initialiseCommentaryPanel()
const lore = presentation.mountLore?.({ commentary, buffered: persistent })
const selection = initialisePicker({
  group: find('opponent-options'), human: find('human-player'), random: find('random-opponent'),
  humanAvatar: find('human-picker-avatar'),
  confirmation: find('opponent-confirmation'), start: find('start')
})
const records = local ? createRecordFeed({
  scope: presentation.preview ? 'review' : 'game',
  read: () => local.readReceipts(),
  publish(model, failed) {
    statisticsFailed = failed
    statistics.update(model, failed)
    updatePickerRecords()
    if (current?.phase === 'complete' && !find('result').hidden) updateResultRecords()
  }
}) : null

function updatePickerRecords() {
  if (!local) return
  const { human, opponent } = selection.read()
  const personal = records.model?.forVariant(find('poker-variant').value).forIdentity(human)
  selection.updateRecords(personal ? id => recordLabel(personal.opponents.get(id)) : null)
  find('opponent-statistics').disabled = !opponent
}

function updateResultRecords() {
  if (!local) return
  const summary = find('result-record')
  const net = find('result-net-chips')
  const milestone = find('result-milestone')
  summary.hidden = false
  const id = local.active?.id
  const personal = records.model?.forVariant(activeMatch.variant).forIdentity(activeMatch.human.id)
  const receipt = personal?.outcomes.find(row => row.id === id)
  net.hidden = !receipt
  if (!id || !local.active.terminal || !receipt) {
    summary.textContent = statisticsFailed ? 'Local records are unavailable.' :
      records.model ? 'A validated receipt is needed to display the record.' : 'Reading the committed result…'
    milestone.hidden = true
    return
  }
  net.textContent = `Net chips this match · ${netChipLabel({
    completed: 1, netSamples: Number(receipt.netChips != null), netChips: receipt.netChips
  })}`
  const versus = personal.opponents.get(activeMatch.opponent.id)
  summary.textContent = `Head-to-head ${recordLabel(versus)}. Overall ${recordLabel(personal.overall)}.`
  const events = records.model.invalid ? [] : historyContext(personal, activeMatch.opponent.id, { resultId: id })
  const achievement = events[0]
  milestone.hidden = !achievement
  if (achievement) milestone.textContent = achievement.type === 'history-break'
    ? `Ended a ${achievement.streak}-match losing streak against this opponent.`
    : streakLabel({ outcome: 'Win', length: achievement.streak }) + ' against this opponent.'
  if (milestoneFor === id) {
    milestoneFor = null
    commentary.history(events)
  }
}

function showContribution() {
  const valid = amount.checkValidity() && Number.isSafeInteger(amount.valueAsNumber)
  find('contribution').textContent = valid ? `Adds ${fmt(amount.valueAsNumber - current.streetChips[0])} chips` : ''
}

document.title = config.title + ' · JPL Arcade'
find('title').textContent = config.title

function drawCards(id, cards, winning = [], slots = cards.length) {
  const group = find(id)
  const previous = group.children
  for (let index = 0; index < slots; index += 1) {
    const card = cards[index] ?? ''
    const winningCard = winning.includes(card)
    if (previous[index]?.dataset.card === card && previous[index].classList.contains('winning') === winningCard) continue
    const tile = document.createElement('span')
    tile.className = 'card'
    tile.dataset.card = card
    if (card === 'back') {
      tile.classList.add('back', 'arrive')
      const monogram = document.createElement('span')
      monogram.textContent = 'JPL'
      tile.append(monogram)
      tile.setAttribute('aria-label', 'Face-down card')
      tile.setAttribute('role', 'img')
    } else if (card) {
      const face = cardFace(card)
      tile.setAttribute('aria-label', face.label + (winningCard ? ', winning hand' : ''))
      tile.setAttribute('role', 'img')
      tile.classList.add('face', face.colour)
      tile.classList.toggle('arrive', previous[index]?.dataset.card !== card)
      tile.classList.toggle('winning', winningCard)
      const corner = document.createElement('span')
      corner.className = 'corner'
      const rank = document.createElement('b')
      rank.textContent = face.rank
      const pip = document.createElement('span')
      pip.textContent = face.symbol
      corner.append(rank, pip)
      tile.append(corner, corner.cloneNode(true))
      if (face.court) {
        const namespace = 'http://www.w3.org/2000/svg'
        const art = document.createElementNS(namespace, 'svg')
        art.setAttribute('class', 'portrait')
        art.setAttribute('aria-hidden', 'true')
        const use = document.createElementNS(namespace, 'use')
        use.setAttribute('href', `#court-${face.court}`)
        art.append(use)
        tile.append(art)
      } else {
        const mark = document.createElement('span')
        mark.className = 'centre-pip'
        mark.textContent = face.symbol
        tile.append(mark)
      }
    } else {
      tile.classList.add('empty')
      tile.setAttribute('aria-hidden', 'true')
    }
    if (previous[index]) previous[index].replaceWith(tile)
    else group.append(tile)
  }
  while (previous.length > slots) group.lastElementChild.remove()
}

function describeFold({ winners, pot }) {
  return winners[0] === 0 ? `Computer folds. You win ${fmt(pot)}.` : `You fold. Computer wins ${fmt(pot)}.`
}

function commentaryView({ phase, blinds, completedHands, result, events, tabled, board, stacks, variant }) {
  return { phase, blinds, completedHands, result, events, tabled, board, stacks, variant }
}

function render(view, { revision: nextRevision, locked, message, duration }) {
  const prior = current
  const changed = revision !== nextRevision
  current = view
  revision = nextRevision
  find('setup').hidden = Boolean(view)
  find('game').hidden = !view
  commentary.watch(view, locked)
  if (!local && (locked || !view)) lore?.read({ phase: 'betting' })
  if (!view) return
  const dealing = (!prior || prior.button !== view.button || prior.result) && !view.result
  if (dealing) for (const id of ['cards0', 'cards1', 'board']) find(id).replaceChildren()

  const hand = view.completedHands + (view.result ? 0 : 1)
  const { level, small, big } = view.blinds
  find('hand').textContent = `Hand ${hand}`
  find('blinds').textContent = `Level ${level} · ${fmt(small)} / ${fmt(big)}`
  const until = level * 10 - view.completedHands
  find('progress').textContent = level === 15 ? 'Final blind level' :
    until === 0 ? 'Blinds rise next hand' : `${until} ${until === 1 ? 'hand' : 'hands'} to next level`

  for (const seat of [0, 1]) {
    const stack = find(`stack${seat}`)
    const committed = find(`commit${seat}`)
    stack.textContent = `Stack ${fmt(view.stacks[seat])}`
    const text = `Street bet ${fmt(view.streetChips[seat])}`
    if (committed.textContent !== text) {
      committed.textContent = text
      committed.animate?.(reduced.matches ? [] : [{ opacity: .5 }, { opacity: 1 }], { duration: reduced.matches ? 0 : 160 })
    }
    find(`dealer${seat}`).hidden = seat !== view.button
  }
  const showdown = showdownResult(view)
  const winningCards = seat => showdown?.hands.find(hand => hand.seat === seat)?.cards ?? []
  drawCards('cards0', view.holeCards, winningCards(0))
  const visible = view.tabled.find(hand => hand.seat === 1)
  drawCards('cards1', visible?.cards ?? Array(variantFor(view.variant).holeCount).fill('back'), winningCards(1))
  drawCards('board', view.board, showdown?.hands.flatMap(hand => hand.cards) ?? [], 5)
  find('pot').textContent = fmt(view.pot)
  if (view.result && !prior?.result && !reduced.matches) {
    find('pot').parentElement.animate([{ opacity: .5 }, { opacity: 1 }], 220)
  }
  const street = { preflop: 'Preflop', flop: 'Flop', turn: 'Turn', river: 'River' }[view.street]
  const status = view.result ? showdown?.text ?? describeFold(view.result) :
    view.actor === 0 ? `${street} · Your turn` :
    view.actor === 1 ? `${street} · Computer’s turn` :
    view.tabled.length ? `${street} · Showdown` : street
  if (find('status').textContent !== status) find('status').textContent = status

  const yourTurn = !locked && view.actor === 0
  const { actions, range, call, allInTo } = view.legal
  const sizedAction = actions.includes('raise') ? 'raise' : 'bet'
  for (const button of actionButtons) {
    button.disabled = !yourTurn || !actions.includes(button.dataset.action)
    if (button.dataset.action === 'call') button.textContent = call ? `Call ${fmt(call)}` : 'Call'
    if (button.dataset.action === 'all-in') button.textContent = allInTo ? `All-in to ${fmt(allInTo)}` : 'All-in'
  }
  find('next').hidden = locked || view.phase !== 'between-hands'
  const summary = yourTurn ? [
    call ? `To call ${fmt(call)}` : 'No chips to call',
    range ? `Minimum ${sizedAction} to ${fmt(range.minTo)}` : 'No standard bet or raise'
  ].join(' · ') : ''
  find('legal-summary').textContent = summary
  sizing.hidden = !yourTurn || !range
  if (yourTurn && range) {
    amount.min = range.minTo
    amount.max = range.maxTo
    if (changed) amount.value = range.minTo
    showContribution()
    find('amount-label').textContent = sizedAction === 'raise' ? 'Raise to' : 'Bet to'
    wager.textContent = sizedAction === 'raise' ? 'Raise' : 'Bet'
    for (const button of presets) {
      const target = quickAmount(view, Number(button.dataset.fraction))
      button.setAttribute('aria-label', `${button.textContent}, ${sizedAction} to ${fmt(target)}`)
    }
  }
  find('feedback').textContent = message ?? ''
  const finished = !locked && view.phase === 'complete'
  find('result').hidden = !finished
  if (finished) {
    find('rematch').hidden = !activeMatch.opponent.enabled || activeMatch.human.enabled === false
    paintAvatar(find('result-human-avatar'), activeMatch.human)
    paintAvatar(find('result-opponent-avatar'), activeMatch.opponent)
    find('winner').textContent = view.winner === 0 ? 'You win the match' : 'Computer wins the match'
    const seconds = Math.floor(duration / 1000)
    find('match-summary').textContent = `You ${fmt(view.stacks[0])} · Computer ${fmt(view.stacks[1])} · ${view.completedHands} ${view.completedHands === 1 ? 'hand' : 'hands'} · Level ${level} · ${Math.floor(seconds / 60)}m ${seconds % 60}s`
    find('winner').focus()
  }
  celebrations.render(view)
  if (!locked) {
    chipAudio.play(cueFeed.read(view))
    if (local) {
      lore?.flush()
      commentary.show()
      if (finished) updateResultRecords()
    } else {
      commentary.update(commentaryView(view))
      lore?.read({ phase: view.phase, completedHands: view.completedHands, humanChips: view.stacks[0] })
    }
  }
}

const session = createSession({
  render, nextDelay: config.nextHandMs, motion: () => !reduced.matches,
  makeMatch: saved => createMatch({ saved, variant: activeMatch.variant }),
  makePolicy: saved => createOpponent(activeMatch.profile, undefined, saved),
  deferOpponent: pending => lore?.defer(pending),
  prepare: view => {
    if (!local) return
    commentary.update(commentaryView(view), false)
    lore?.read({ phase: view.phase, completedHands: view.completedHands, humanChips: view.stacks[0] })
  },
  save: local && (async payload => {
    const saved = await local.save({ ...payload, presentation: { commentary: commentary.snapshot(), lore: lore?.snapshot() } })
    find('storage-message').textContent = 'Match saved on this device.'
    if (saved.terminal) {
      milestoneFor = saved.id
      void records.refresh({ notify: true })
    }
  }),
  onSaveError: storageError
})
export async function startLocalMatch(opponent, human, proposed) {
  const identity = snapshotMatch(opponent, human, proposed, find('poker-variant').value)
  if (local) {
    await loaded
    if (!storageReady || session.saving || changingStorage || startingMatch) return
    if (invalidSave) { showSaved(); return }
    if (local.active !== null && !local.active.terminal) {
      if (!window.confirm('Abandon the unfinished match and start a new one? It will be recorded as abandoned.')) return
      if (!await changeStorage(() => local.retire())) return
    }
  }
  activeMatch = identity
  await restart()
}
function showIdentity() {
  find('active-variant').textContent = variantFor(activeMatch.variant).name
  find('opponent-name').textContent = `Opponent · ${activeMatch.opponent.name}`
  find('human-name').textContent = `You · ${activeMatch.human.name}`
  paintAvatar(find('opponent-avatar'), activeMatch.opponent)
  paintAvatar(find('human-avatar'), activeMatch.human)
}
async function restart(rematch = false) {
  if (local && (!storageReady || session.saving || changingStorage || startingMatch)) return
  startingMatch = true
  try {
    if (rematch) activeMatch = snapshotMatch(activeMatch.opponent.id, activeMatch.human.id, undefined, activeMatch.variant)
    const currentRecords = await records?.refresh()
    local?.start(activeMatch)
    milestoneFor = null
    showIdentity()
    celebrations.reset()
    cueFeed.reset()
    lore?.reset(activeMatch)
    const personal = currentRecords?.forVariant(activeMatch.variant).forIdentity(activeMatch.human.id)
    const historical = personal && !currentRecords.invalid
      ? historyContext(personal, activeMatch.opponent.id, { rematch }) : []
    commentary.start(activeMatch, rematch, undefined, undefined, historical)
    session.start()
    if (!local) find('status').focus()
  } finally {
    startingMatch = false
  }
}

const preferenceControls = {
  mode: 'commentary-mode', frequency: 'commentary-frequency', mute: 'commentary-mute',
  filter: 'commentary-filter', idle: 'commentary-idle', lore: 'lore-enabled', extended: 'lore-extended',
  chipSounds: 'chip-sounds', soundMuted: 'sound-muted', soundVolume: 'sound-volume', variant: 'poker-variant'
}
let storageReady = false
let changingStorage = false
let invalidSave = false

function storageError(error) {
  find('storage-message').textContent = `Arcade save unavailable. ${error?.message ?? 'Reload the latest checkpoint.'}`
  find('reload-save').hidden = false
}

function showSaved() {
  const record = local?.active
  find('saved-match').hidden = record == null
  invalidSave = false
  if (record == null) return
  try {
    const { identity, view } = validateCheckpoint(record)
    find('saved-heading').textContent = record.terminal ? 'Saved result' : 'Unfinished match'
    find('saved-summary').textContent = `${variantFor(identity.variant).short} · ${identity.human.name} ${fmt(view.stacks[0])} · ${identity.opponent.name} ${fmt(view.stacks[1])} · Level ${view.blinds.level} · ${view.completedHands} completed hands · Saved ${new Date(record.savedAt).toLocaleString('en-AU')}`
    find('resume-match').textContent = record.terminal ? 'View result' : 'Resume match'
  } catch (error) {
    invalidSave = true
    find('saved-heading').textContent = 'Saved match needs recovery'
    find('saved-summary').textContent = `${error.message} Set it aside to keep a local recovery copy and start again.`
  }
  find('resume-match').hidden = invalidSave
  find('abandon-match').hidden = invalidSave || record.terminal
  find('retire-incompatible').hidden = !invalidSave
}

function applyPreferences() {
  const value = local.preferences
  selection.restore(value)
  for (const [key, id] of Object.entries(preferenceControls)) {
    const control = find(id)
    if (control.type === 'checkbox') control.checked = value[key]
    else control.value = value[key]
  }
  updatePickerRecords()
  updateAudio()
}

async function savePreferences() {
  if (!storageReady || changingStorage) return
  const value = { version: preferenceVersion, ...selection.read() }
  for (const [key, id] of Object.entries(preferenceControls)) {
    const control = find(id)
    value[key] = control.type === 'checkbox' ? control.checked :
      control.type === 'range' ? control.valueAsNumber : control.value
  }
  try { await local.prefer(value) } catch (error) { storageError(error) }
}

async function changeStorage(operation) {
  if (changingStorage || session.saving || startingMatch) return false
  changingStorage = true
  try {
    await operation()
    find('storage-message').textContent = ''
    find('reload-save').hidden = true
    showSaved()
    return true
  } catch (error) {
    storageError(error)
    return false
  } finally { changingStorage = false }
}

function setup() {
  lore?.reset(null)
  celebrations.reset()
  cueFeed.reset()
  session.reset()
  milestoneFor = null
  showSaved()
  updatePickerRecords()
  find('start').focus()
}

function loadStorage() {
  return changeStorage(async () => {
    await local.reload()
    applyPreferences()
    storageReady = true
    find('arcade-storage').dataset.state = 'ready'
    void records.refresh()
  })
}

const loaded = local ? loadStorage() : Promise.resolve()
if (local) {
  const openStats = (human, versus) => {
    statistics.show(human, versus)
    void records.refresh()
  }
  for (const id of ['open-statistics', 'opponent-statistics', 'result-statistics']) find(id).hidden = false
  find('open-statistics').addEventListener('click', () => openStats(selection.read().human))
  find('opponent-statistics').addEventListener('click', () => {
    const { human, opponent } = selection.read()
    if (opponent) openStats(human, opponent)
  })
  find('result-statistics').addEventListener('click', () => openStats(activeMatch.human.id))
  for (const id of ['human-player', 'opponent-options', 'poker-variant']) find(id).addEventListener('change', updatePickerRecords)
  find('random-opponent').addEventListener('click', updatePickerRecords)
  updatePickerRecords()
  window.addEventListener('focus', () => { if (storageReady) void records.refresh() })
  document.addEventListener('visibilitychange', () => {
    if (storageReady && !document.hidden) void records.refresh()
  })
  find('arcade-storage').hidden = false
  for (const id of ['human-player', 'opponent-options', ...Object.values(preferenceControls)]) {
    find(id).addEventListener('change', savePreferences)
  }
  find('random-opponent').addEventListener('click', savePreferences)
  find('resume-match').addEventListener('click', () => {
    if (session.saving || changingStorage || invalidSave) return
    try {
      const { identity, saved, view, presentation: visual } = local.resume()
      activeMatch = identity
      showIdentity()
      celebrations.reset(view.result ? view.completedHands : 0)
      commentary.start(identity, false, visual?.commentary, commentaryView(view))
      lore?.reset(identity, visual?.lore)
      cueFeed.reset(view)
      session.resume(saved)
      find('status').focus()
    } catch (error) { storageError(error) }
  })
  find('pause-match').hidden = false
  find('pause-match').addEventListener('click', () => { if (!session.saving) setup() })
  find('abandon-match').addEventListener('click', () => {
    if (window.confirm('Abandon this match? It will not count as a win or a loss.')) {
      void changeStorage(async () => { await local.retire(); void records.refresh({ notify: true }) })
    }
  })
  find('retire-incompatible').addEventListener('click', () => {
    if (window.confirm('Preserve a recovery copy and remove this checkpoint from the active slot?')) {
      void changeStorage(() => local.retire({ preserve: true }))
    }
  })
  find('reload-save').addEventListener('click', async () => {
    if (session.saving) return
    setup()
    await loadStorage()
  })
  find('reset-storage').addEventListener('click', async () => {
    const input = find('reset-confirmation')
    if (input.value !== 'RESET') { find('storage-message').textContent = 'Type RESET to clear local Arcade data.'; return }
    if (session.saving || startingMatch) { find('storage-message').textContent = 'Wait for the current save before clearing data.'; return }
    setup()
    if (await changeStorage(() => local.reset(input.value))) {
      input.value = ''
      applyPreferences()
      storageReady = true
      find('storage-message').textContent = 'Local Arcade data cleared.'
      void records.refresh({ notify: true })
    }
  })
}
find('start').addEventListener('click', () => {
  const choice = selection.read()
  if (choice.opponent) startLocalMatch(choice.opponent, choice.human).catch(storageError)
})
find('rematch').addEventListener('click', () => { restart(true).catch(storageError) })
find('next').addEventListener('click', () => session.next())
find('reset').addEventListener('click', () => {
  setup()
})
for (const button of actionButtons) {
  button.addEventListener('click', () => session.submit(revision, { type: button.dataset.action }))
}
for (const button of presets) {
  button.addEventListener('click', () => {
    amount.value = quickAmount(current, Number(button.dataset.fraction))
    showContribution()
    find('feedback').textContent = ''
  })
}
amount.addEventListener('input', showContribution)
sizing.addEventListener('submit', event => {
  event.preventDefault()
  if (sizing.hidden) return
  if (!amount.checkValidity() || !Number.isSafeInteger(amount.valueAsNumber)) {
    find('feedback').textContent = `Enter a whole-chip total from ${fmt(Number(amount.min))} to ${fmt(Number(amount.max))}.`
    amount.focus()
    return
  }
  session.submit(revision, { type: current.legal.actions.includes('raise') ? 'raise' : 'bet', to: amount.valueAsNumber })
})

void loaded.then(initialised => {
  if (local && !initialised) return
  const splash = find('arcade-startup')
  if (!splash) return
  splash.dataset.ready = 'true'
  splash.dispatchEvent(new Event('arcade-ready'))
  // The ready table owns the fallback if branding never releases the gate.
  setTimeout(() => {
    if (!splash.isConnected) return
    const game = document.querySelector('main')
    splash.remove()
    game.hidden = false
    game.inert = false
    if (!document.hidden) game.focus({ preventScroll: true })
  }, Math.max(250, 2300 - performance.now()))
})
