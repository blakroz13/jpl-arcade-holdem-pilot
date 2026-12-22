import { createCommentary } from './commentary-engine.mjs'
import { generalTemplates } from './commentary-content.mjs'
import { createPublicCommentaryFeed } from './commentary-events.mjs'
import { paintAvatar } from './opponent-picker.mjs'
import { presentation } from './presentation.mjs'
import { roster } from './player-roster.mjs'

export function createDialogueState(limit = 8) {
  let current = null
  let pinned = null
  const history = []
  return {
    add(line) {
      history.unshift(line)
      if (history.length > limit) history.pop()
      current = line
      if (line.extended && !pinned) pinned = line
    },
    dismiss() {
      if (current === pinned) current = null
      pinned = null
    },
    snapshot() { return { current: pinned ?? current, history: history.slice() } }
  }
}

export function initialiseCommentaryPanel() {
  const get = id => document.getElementById(id)
  const mode = get('commentary-mode')
  const frequency = get('commentary-frequency')
  const mute = get('commentary-mute')
  const filter = get('commentary-filter')
  const idleOption = get('commentary-idle')
  const dismiss = get('commentary-dismiss')
  let identities, feed, engine, opening
  let idleTimer, humanTurn = false, suppressIdle = false
  let state = createDialogueState()

  function show() {
    const { current, history } = state.snapshot()
    const speaker = current && current.speaker !== 'table' ? roster[current.speaker] : null
    get('commentary-line').hidden = mute.checked || !current
    get('commentary-history').hidden = mute.checked || !history.length
    if (current) {
      get('commentary-speaker').textContent = speaker?.name ?? 'Table'
      get('commentary-avatar').hidden = !speaker
      if (speaker) paintAvatar(get('commentary-avatar'), speaker)
      dismiss.textContent = speaker?.name === 'Karl' ? 'That’s enough, Karl' : 'Dismiss'
      if (get('commentary-text').textContent !== current.text) get('commentary-text').textContent = current.text
      dismiss.hidden = !current.extended
    }
    get('commentary-list').replaceChildren(...history.map(line => {
      const item = document.createElement('li')
      const name = roster[line.speaker]?.name ?? 'Table'
      item.textContent = `${name}: ${line.text}`
      return item
    }))
  }

  dismiss.addEventListener('click', () => {
    state.dismiss()
    show()
    get('commentary-settings').focus()
  })
  function pick(events, display = true) {
    if (!engine) return
    const line = engine.pick(events, identities, {
      mode: mode.value, filter: filter.checked, mute: mute.checked, frequency: frequency.value
    })
    if (line) { state.add(line); if (display) show() }
  }

  function setIdle() {
    clearTimeout(idleTimer)
    if (idleOption.checked && !mute.checked && humanTurn && !suppressIdle && engine) {
      idleTimer = setTimeout(() => {
        if (humanTurn && idleOption.checked && !mute.checked && !state.snapshot().current?.extended) {
          pick([{ type: 'idle', priority: 1 }])
        }
      }, 24000)
    }
  }

  idleOption.addEventListener('change', setIdle)
  mute.addEventListener('change', () => { show(); setIdle() })
  for (const control of [mode, filter]) control.addEventListener('change', () => {
    // Already rendered lines may belong to a different mode or filter setting.
    state = createDialogueState()
    show()
  })

  return {
    start(match, rematch = false, saved, restoringView, historical = []) {
      identities = match
      const templates = [...generalTemplates, ...presentation.templates]
      try { engine = createCommentary({ templates, preview: presentation.preview, saved: saved?.engine }) }
      catch { engine = createCommentary({ templates, preview: presentation.preview }) }
      feed = createPublicCommentaryFeed(saved?.feed)
      if (restoringView && !saved?.feed) feed.read(restoringView)
      state = createDialogueState()
      if (saved?.mode === mode.value && saved.filter === filter.checked && Array.isArray(saved.history)) {
        for (const line of saved.history.slice(0, 8).reverse()) {
          if (typeof line?.text === 'string' && line.text.length < 2000 &&
              templates.some(template => template.id === line.id && template.mode === mode.value &&
                template.speaker === line.speaker)) state.add({ ...line, extended: false })
        }
      }
      opening = restoringView ? null : [{ type: rematch ? 'rematch' : 'intro', priority: 11 }, ...historical]
      suppressIdle = Boolean(restoringView)
      humanTurn = false
      setIdle()
      show()
    },
    update(view, display = true) {
      if (!feed) return
      suppressIdle = false
      const events = feed.read(view)
      if (opening) events.unshift(...opening)
      opening = null
      pick(events, display)
    },
    show,
    snapshot: () => ({ engine: engine?.snapshot(), feed: feed?.snapshot(),
      history: state.snapshot().history, mode: mode.value, filter: filter.checked }),
    watch(view, locked) {
      const waiting = !locked && view?.phase === 'betting' && view.actor === 0
      if (waiting === humanTurn) return
      humanTurn = waiting
      setIdle()
    },
    lore(type, character, display = true) { pick([{ type, character, priority: 15 }], display) },
    history(events) { pick(events) }
  }
}
