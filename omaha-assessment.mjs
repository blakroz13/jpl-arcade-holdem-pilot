import { inspectOmaha } from './evaluator.mjs'

const rank = card => '23456789TJQKA'.indexOf(card[0]) + 2
const cap = value => Math.min(1, Math.max(0, value))
const pairs = cards => cards.flatMap((card, index) => cards.slice(index + 1).map(next => [card, next]))
const suitCount = (cards, suit) => cards.filter(card => card[1] === suit).length
const windows = Array.from({ length: 10 }, (_, index) =>
  Array.from({ length: 5 }, (_, offset) => index + offset === 0 ? 14 : index + offset + 1))

export function assessOmaha(hole, board) {
  const ranks = hole.map(rank)
  const holdings = pairs(hole)
  const suits = [...'cdhs'].map(suit => [suit, suitCount(hole, suit)])
  const suited = suits.filter(([, count]) => count >= 2).length
  const connections = holdings.filter(([a, b]) => Math.abs(rank(a) - rank(b)) <= 2 && rank(a) !== rank(b)).length
  const pocket = [...new Set(ranks)].filter(value => ranks.filter(card => card === value).length === 2)
  const startingStrength = cap(.13 + ranks.reduce((a, b) => a + b, 0) / 190 +
    suited * .09 + connections * .037 + pocket.reduce((sum, value) => sum + value * .009, 0) -
    (ranks.length - new Set(ranks).size - pocket.length) * .06)
  if (!board.length) return { startingStrength, category: 0, madeStrength: 0, straightDraw: 0, flushDraw: false }

  const category = inspectOmaha(hole, board).rank
  const drawing = board.length < 5
  const flushSuits = drawing && category < 6
    ? suits.filter(([suit, count]) => count >= 2 && suitCount(board, suit) === 2) : []
  const missing = new Set()
  if (drawing && category < 5) {
    const boardPairs = pairs(board)
    for (const [a, b] of holdings) {
      for (const [c, d] of boardPairs) {
        const four = new Set([rank(a), rank(b), rank(c), rank(d)])
        if (four.size !== 4) continue
        for (const run of windows) {
          const absent = run.filter(value => !four.has(value))
          if (absent.length === 1) missing.add(absent[0])
        }
      }
    }
  }
  const nutDraw = flushSuits.some(([suit]) => hole.includes('A' + suit))
  const madeStrength = cap(([0, .12, .28, .46, .61, .71, .81, .90, .96, .99][category]) +
    (nutDraw ? .065 : 0))
  return { startingStrength, category, madeStrength, straightDraw: Math.min(2, missing.size),
    flushDraw: flushSuits.length > 0 }
}
