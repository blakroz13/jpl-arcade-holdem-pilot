import * as solver from './vendor/pokersolver-2.1.4/pokersolver.js'

// Upstream exports CommonJS in Node and supplies Hand on window in a browser.
const Hand = solver.default?.Hand ?? globalThis.window?.Hand

export function inspectHand(cards) {
  const { rank, name, descr } = Hand.solve(cards, 'standard')
  return { rank, name, description: descr }
}

export function describeBestFive(holeCards, board) {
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

export function evaluateShowdown(holeCards, board) {
  const hands = holeCards.map(cards => Hand.solve([...cards, ...board], 'standard'))
  return Hand.winners(hands).map(hand => hands.indexOf(hand))
}
