import { blindsFor, blindVersion } from './blinds.mjs'
import { copyDeck, randomIndex, shuffleDeck } from './deck.mjs'
import { evaluateShowdown } from './evaluator.mjs'
import { defaultVariant, variantFor } from './variants.mjs'

const streets = ['preflop', 'flop', 'turn', 'river']
const other = seat => 1 - seat
const total = chips => chips[0] + chips[1]
export const rulesVersion = 1

export function dividePot(pot, winners, button) {
  const shares = [0, 0]
  for (const seat of winners) shares[seat] = Math.floor(pot / winners.length)
  shares[winners.length === 2 ? other(button) : winners[0]] += pot % winners.length
  return shares
}

function commit(state, seat, amount) {
  state.stacks[seat] -= amount
  state.streetChips[seat] += amount
  state.committed[seat] += amount
}

function legalActions(state, seat) {
  const actions = []
  if (state.phase !== 'betting' || state.actor !== seat) return { actions }
  const opponent = other(seat)
  const { stacks, streetChips, wager, fullRaise } = state
  const opponentAllIn = stacks[opponent] === 0
  const price = opponentAllIn ? streetChips[opponent] : wager
  const due = Math.max(0, price - streetChips[seat])
  const call = Math.min(stacks[seat], due)
  actions.push(...(due ? ['fold', 'call'] : ['check']))
  const maxTo = streetChips[seat] + stacks[seat]
  const minTo = wager + fullRaise
  const canIncrease = !opponentAllIn && maxTo > wager &&
    (state.actedAt[seat] === null || wager - state.actedAt[seat] >= fullRaise)
  const range = canIncrease && maxTo >= minTo ? { minTo, maxTo } : null
  if (range) actions.push(wager ? 'raise' : 'bet')
  if (canIncrease || (due && call === stacks[seat])) actions.push('all-in')
  return { actions, call, range, allInTo: actions.includes('all-in') ? maxTo : null }
}

function dealStreet(state) {
  state.street += 1
  state.deckIndex += 1 // Burn before each community street.
  const count = state.street === 1 ? 3 : 1
  state.board.push(...state.deck.slice(state.deckIndex, state.deckIndex + count))
  state.deckIndex += count
  state.events.push({ type: 'board', street: streets[state.street], board: state.board.slice() })
}

function returnUnmatched(state) {
  const difference = state.committed[0] - state.committed[1]
  if (!difference) return
  const seat = difference > 0 ? 0 : 1
  const amount = Math.abs(difference)
  state.stacks[seat] += amount
  state.committed[seat] -= amount
  state.streetChips[seat] -= amount
  state.events.push({ type: 'return', seat, amount })
}

function settle(state, winners, reason) {
  const pot = total(state.committed)
  const awards = dividePot(pot, winners, state.button)
  state.stacks = state.stacks.map((stack, seat) => stack + awards[seat])
  state.committed = [0, 0]
  state.streetChips = [0, 0]
  state.actor = null
  state.completedHands += 1
  state.winner = state.stacks.indexOf(80000)
  state.phase = state.winner === -1 ? 'between-hands' : 'complete'
  state.result = { reason, winners, pot, awards }
  state.events.push({ type: 'settle', ...state.result })
}

function showdown(state, evaluate, allIn) {
  const first = state.aggressor ?? other(state.button)
  state.tabled = allIn ? [0, 1] : [first, other(first)]
  state.events.push({ type: 'table', seats: state.tabled.slice() })
  while (state.street < 3) dealStreet(state)
  const winners = evaluate(structuredClone(state.holeCards), state.board.slice())
  if (!Array.isArray(winners) || !winners.length ||
      new Set(winners).size !== winners.length || !winners.every(seat => seat === 0 || seat === 1)) {
    throw new Error('Evaluator returned invalid showdown winners')
  }
  settle(state, winners.slice(), 'showdown')
}

function advance(state, evaluate) {
  if (state.stacks.includes(0)) {
    const live = state.stacks.findIndex(stack => stack > 0)
    if (live !== -1 && state.streetChips[live] < state.streetChips[other(live)]) {
      state.actor = live
      return
    }
    returnUnmatched(state)
    showdown(state, evaluate, true)
    return
  }
  if (!state.actedAt.includes(null) && state.streetChips.every(chips => chips === state.wager)) {
    if (state.street === 3) {
      showdown(state, evaluate, false)
      return
    }
    dealStreet(state)
    state.streetChips = [0, 0]
    state.actedAt = [null, null]
    state.wager = 0
    state.fullRaise = state.blinds.big
    state.aggressor = null
    state.actor = other(state.button)
  }
}

function play(state, seat, action, evaluate) {
  const { actions, range, call, allInTo } = legalActions(state, seat)
  const { type, to } = action ?? {}
  const sized = type === 'bet' || type === 'raise'
  if (!actions.includes(type) || (sized
    ? !Number.isSafeInteger(to) || to < range.minTo || to > range.maxTo
    : to !== undefined)) throw new RangeError('Illegal poker action')

  const target = sized ? to : type === 'all-in' ? allInTo : state.streetChips[seat] +
    (type === 'call' ? call : 0)
  state.events.push({ type, seat, to: target, street: streets[state.street] })
  if (type === 'fold') {
    returnUnmatched(state)
    settle(state, [other(seat)], 'fold')
    return
  }

  commit(state, seat, target - state.streetChips[seat])
  if (target > state.wager) {
    state.fullRaise = Math.max(state.fullRaise, target - state.wager)
    state.wager = target
    state.aggressor = seat
  }
  state.actedAt[seat] = target
  state.actor = other(seat)
  advance(state, evaluate)
}

function seatView(state, seat, showTabled, variant) {
  return structuredClone({
    phase: state.phase, completedHands: state.completedHands, blindVersion, variant: variant.id,
    winner: state.winner === -1 ? null : state.winner, seat, button: state.button,
    actor: state.actor, street: state.deck ? streets[state.street] : null,
    blinds: state.blinds, stacks: state.stacks, pot: total(state.committed),
    streetChips: state.streetChips, board: state.board,
    holeCards: state.holeCards[seat], events: state.events, result: state.result,
    ...(showTabled && {
      tabled: state.tabled.map(tabledSeat => ({ seat: tabledSeat, cards: state.holeCards[tabledSeat] }))
    }),
    legal: legalActions(state, seat)
  })
}

function freshState() {
  return {
    phase: 'between-hands', completedHands: 0, winner: -1, button: null,
    actor: null, blinds: null, stacks: [40000, 40000], committed: [0, 0],
    streetChips: [0, 0], board: [], holeCards: [[], []], events: [], tabled: [], result: null
  }
}

function beginHand(next, deck, button, evaluate, holeCount) {
  const bigSeat = other(button)
  const blinds = blindsFor(next.completedHands)
  const holeCards = []
  holeCards[bigSeat] = Array.from({ length: holeCount }, (_, index) => deck[index * 2])
  holeCards[button] = Array.from({ length: holeCount }, (_, index) => deck[index * 2 + 1])
  Object.assign(next, {
    phase: 'betting', button, blinds, actor: button, deck, deckIndex: holeCount * 2, holeCards,
    openingStacks: next.stacks.slice(),
    board: [], street: 0, actedAt: [null, null], wager: blinds.big, fullRaise: blinds.big,
    result: null, events: [], tabled: [], aggressor: null
  })
  for (const [seat, amount] of [[button, blinds.small], [bigSeat, blinds.big]]) {
    const posted = Math.min(next.stacks[seat], amount)
    commit(next, seat, posted)
    next.events.push({ type: 'blind', seat, to: posted })
  }
  advance(next, evaluate)
}

function restoreState(saved, evaluate, variant) {
  if (saved.version !== variant.rulesVersion || saved.blindVersion !== blindVersion) {
    throw new RangeError('This match uses an unsupported poker rules or blind version.')
  }
  const state = saved.state
  try {
    if (!state || ![0, 1].includes(state.button) || !Number.isSafeInteger(state.completedHands) ||
        !Array.isArray(state.openingStacks) || state.openingStacks.length !== 2 ||
        !state.openingStacks.every(stack => Number.isSafeInteger(stack) && stack > 0) ||
        total(state.openingStacks) !== 80000 || !Array.isArray(state.events) || state.events.length > 1024) {
      throw new Error('Invalid hand header')
    }
    const replay = freshState()
    replay.completedHands = state.completedHands - Number(Boolean(state.result))
    replay.stacks = state.openingStacks.slice()
    beginHand(replay, copyDeck(state.deck), state.button, evaluate, variant.holeCount)
    for (const event of state.events) {
      if (!['check', 'call', 'fold', 'all-in', 'bet', 'raise'].includes(event.type)) continue
      play(replay, event.seat, { type: event.type, to: ['bet', 'raise'].includes(event.type) ? event.to : undefined }, evaluate)
    }
    if (Object.keys(replay).length !== Object.keys(state).length ||
        Object.entries(replay).some(([key, value]) => JSON.stringify(value) !== JSON.stringify(state[key]))) {
      throw new Error('Checkpoint differs from its replay')
    }
    return replay
  } catch {
    throw new RangeError('Saved hand did not pass card, betting and chip integrity checks.')
  }
}

export function createMatch({ deckRandom, deckForHand, evaluate, saved, variant: requested } = {}) {
  const variant = saved ? variantFor(saved.variant, saved.version) : variantFor(requested ?? defaultVariant)
  if (requested !== undefined && requested !== variant.id) throw new RangeError('Saved match variant does not match.')
  const decideShowdown = evaluate ?? ((hole, board) => evaluateShowdown(hole, board, variant.id))
  let state = saved ? restoreState(saved, decideShowdown, variant) : freshState()

  // Commit a transition only after validation, evaluation and chip checks succeed.
  function transition(update) {
    const next = structuredClone(state)
    update(next)
    if (total(next.stacks) + total(next.committed) !== 80000 ||
        [...next.stacks, ...next.committed].some(chips => !Number.isSafeInteger(chips) || chips < 0)) {
      throw new Error('Invalid chip state')
    }
    state = next
  }

  return Object.freeze({
    startHand() {
      if (state.phase !== 'between-hands') throw new RangeError('Cannot start a hand now')
      transition(next => {
        const deck = deckForHand ? copyDeck(deckForHand(next.completedHands)) : shuffleDeck(deckRandom)
        const button = next.button === null ? randomIndex(2, deckRandom) : other(next.button)
        beginHand(next, deck, button, decideShowdown, variant.holeCount)
      })
    },
    act(seat, action) {
      transition(next => play(next, seat, action, decideShowdown))
    },
    humanView() { return seatView(state, 0, true, variant) },
    opponentView() { return seatView(state, 1, false, variant) },
    checkpoint() { return { version: variant.rulesVersion, variant: variant.id, blindVersion, state: structuredClone(state) } }
  })
}
