import { createMatch } from './match.mjs'
import { createOpponent } from './play-policy.mjs'

export function quickAmount(view, fraction) {
  const { range, call } = view.legal
  if (!range) return null
  if (fraction === 0) return range.minTo
  const afterCall = view.streetChips[0] + call
  return Math.min(range.maxTo, Math.max(range.minTo, afterCall + Math.round((view.pot + call) * fraction)))
}

export function presentationFrames(before, after) {
  return after.events.slice(before?.events.length ?? 0).filter(event =>
    event.type === 'table' || event.type === 'board'
  ).map(event => event.type === 'table'
    ? { tabled: after.tabled }
    : { board: event.board, street: event.street })
}

export function createSession({
  makeMatch = createMatch, policy, makePolicy = createOpponent, render, motion = () => true,
  nextDelay = 3000, schedule = setTimeout, cancel = clearTimeout, now = Date.now,
  deferOpponent = () => null, save, prepare = () => {}, onSaveError = () => {}
}) {
  let match, activePolicy, timer, started, finished, revision = 0, cancelDelay
  let locked = false
  let saving = false

  function invalidate() {
    cancel(timer)
    revision += 1
    cancelDelay?.()
    cancelDelay = null
  }

  function later(callback, delay) {
    const expected = revision
    timer = schedule(() => {
      if (expected === revision) callback()
    }, delay)
  }

  function paint(view, message = '') {
    render(view, { revision, locked, message, duration: Math.max(0, (finished ?? now()) - started) })
  }

  function commit(pending, prior, afterCommit) {
    if (!save) {
      afterCommit()
      return
    }
    const expected = revision
    saving = true
    const snapshot = { engine: match.checkpoint(), opponent: activePolicy.snapshot?.(), pending, started }
    Promise.resolve().then(() => save(snapshot)).then(() => {
      if (revision !== expected) return
      saving = false
      afterCommit()
    }, error => {
      if (revision !== expected) return
      invalidate()
      saving = false
      locked = true
      if (prior?.blinds) paint(prior, 'Saving stopped. Reload the last committed Arcade checkpoint.')
      onSaveError(error)
    })
  }

  function ready(view, pending = null) {
    locked = false
    paint(view)
    if (view.phase === 'between-hands') later(next, nextDelay)
    if (pending) {
      later(() => transition(() => match.act(1, pending.action)), 0)
      return
    }
    if (view.actor === 1) later(() => {
      const opponent = match.opponentView()
      let action
      try {
        action = { ...activePolicy(opponent) }
      } catch (error) {
        transition(() => { throw error })
        return
      }
      const expected = revision
      let used = false
      let released = false
      let durable = !save
      const resume = () => {
        released = true
        if (!durable || used || expected !== revision) return
        used = true
        transition(() => match.act(1, action))
      }
      const stop = deferOpponent({ hand: view.completedHands + 1, resume })
      if (stop && !used && revision === expected) cancelDelay = stop
      if (save) {
        locked = true
        commit({ action, hand: view.completedHands + 1, waiting: Boolean(stop) }, view, () => {
          durable = true
          if (!stop || released) resume()
          else { locked = false; paint(view) }
        })
      } else if (!stop && !used) resume()
    }, motion() ? 450 : 120)
  }

  function transition(update, newHand = false) {
    invalidate()
    locked = true
    const before = match.humanView()
    try {
      update()
    } catch {
      locked = false
      paint(before, 'That action was unavailable. Check the current bet and try again.')
      return
    }
    const after = match.humanView()
    activePolicy.observe?.(match.opponentView())
    if (after.phase === 'complete') finished = now()
    prepare(after)
    commit(null, before, () => presentTransition(before, after, newHand))
  }

  function presentTransition(before, after, newHand) {
    const frames = presentationFrames(newHand ? null : before, after)
    if (!frames.length) {
      ready(after)
      return
    }
    let visible = {
      ...after, board: newHand ? [] : before.board, tabled: newHand ? [] : before.tabled,
      street: newHand ? 'preflop' : before.street, result: null, events: [],
      completedHands: after.completedHands - Number(Boolean(after.result)),
      stacks: after.result ? after.stacks.map((stack, seat) => stack - after.result.awards[seat]) : after.stacks,
      pot: after.result ? after.result.pot : after.pot,
      phase: 'betting', actor: null
    }
    function reveal() {
      const frame = frames.shift()
      visible = { ...visible, ...frame }
      paint(visible, frame.tabled ? 'Showdown' : '')
      if (!motion()) {
        if (frames.length) reveal()
        else ready(after)
        return
      }
      later(frames.length ? reveal : () => ready(after), 220)
    }
    reveal()
  }

  function next() {
    if (!match || locked || match.humanView().phase !== 'between-hands') return false
    transition(() => match.startHand(), true)
    return true
  }

  return {
    start() {
      invalidate()
      locked = false
      saving = false
      match = makeMatch()
      activePolicy = policy ?? makePolicy()
      started = now()
      finished = null
      next()
    },
    resume(saved) {
      invalidate()
      saving = false
      match = makeMatch(saved.engine)
      activePolicy = policy ?? makePolicy(saved.opponent)
      started = saved.started
      finished = saved.terminal ? saved.savedAt : null
      ready(match.humanView(), saved.pending)
    },
    reset() {
      invalidate()
      locked = false
      saving = false
      match = null
      render(null, { revision, locked })
    },
    get saving() { return saving },
    next,
    submit(expected, action) {
      if (!match || locked || expected !== revision || match.humanView().actor !== 0) return false
      transition(() => match.act(0, action))
      return true
    }
  }
}
