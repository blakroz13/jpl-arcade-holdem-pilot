import * as solver from './vendor/pokersolver-2.1.4/pokersolver.js'

// Upstream exports CommonJS in Node and supplies Hand on window in a browser.
const Hand = solver.default?.Hand ?? globalThis.window?.Hand

export function inspectHand(cards) {
  const { rank, name, descr } = Hand.solve(cards, 'standard')
  return { rank, name, description: descr }
}

function* subsets(cards, count, start = 0, chosen = []) {
  if (!count) { yield chosen; return }
  for (let index = start; index <= cards.length - count; index++) {
    yield* subsets(cards, count - 1, index + 1, [...chosen, cards[index]])
  }
}

function omahaBest(holeCards, board) {
  if (holeCards.length !== 4 || board.length < 3 || board.length > 5) {
    throw new RangeError('Omaha requires four private cards and three to five board cards.')
  }
  let best
  for (const hole of subsets(holeCards, 2)) {
    for (const community of subsets(board, 3)) {
      const hand = Hand.solve([...hole, ...community], 'standard')
      if (!best || !Hand.winners([best.hand, hand]).includes(best.hand)) best = { hand, hole, community }
    }
  }
  return best
}

export function inspectOmaha(holeCards, board) {
  const { hand } = omahaBest(holeCards, board)
  return { rank: hand.rank, name: hand.name, description: hand.descr }
}

export function describeBestFive(holeCards, board, variant = 'holdem') {
  if (variant === 'omaha') {
    const { hand, hole, community } = omahaBest(holeCards, board)
    return { name: hand.name, description: hand.descr, cards: [...hole, ...community], hole, community }
  }
  const best = Hand.solve([...board, ...holeCards], 'standard')
  const boardHand = Hand.solve(board, 'standard')
  // When the board ties the best seven-card result, show the board alone.
  const hand = Hand.winners([best, boardHand]).includes(boardHand) ? boardHand : best
  return {
    name: hand.name,
    description: hand.descr,
    cards: hand.cards.map(({ value, suit }) => (value === '1' ? 'A' : value) + suit)
  }
}

export function evaluateShowdown(holeCards, board, variant = 'holdem') {
  const hands = holeCards.map(cards => variant === 'omaha'
    ? omahaBest(cards, board).hand : Hand.solve([...cards, ...board], 'standard'))
  return Hand.winners(hands).map(hand => hands.indexOf(hand))
}
