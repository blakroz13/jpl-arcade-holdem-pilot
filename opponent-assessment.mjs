import { inspectHand } from './evaluator.mjs'
import { assessOmaha } from './omaha-assessment.mjs'

const rankOf = card => '23456789TJQKA'.indexOf(card[0]) + 2
const suitCount = (cards, suit) => cards.filter(card => card[1] === suit).length
const categoryStrength = [0, .19, .43, .63, .72, .79, .85, .91, .97, .99]
export const clamp = (value, low = 0, high = 1) => Math.min(high, Math.max(low, value))

// Reconstruct the size of the opposing increment from public actions, not the call amount.
export function facingWager({ blinds, events, street, seat, stacks, legal }) {
  if (!legal.call || !blinds?.big) return null
  let current = street === 'preflop' ? blinds.big : 0
  let minimum = blinds.big
  let latest
  for (const event of events) {
    if (event.street !== street || !['bet', 'raise', 'all-in'].includes(event.type) || event.to <= current) continue
    const increment = event.to - current
    const opening = current === 0
    latest = {
      seat: event.seat,
      kind: event.type === 'all-in' || stacks[1 - seat] === 0 ? 'all-in' :
        increment === minimum ? (opening ? 'minimum-bet' : 'minimum-raise') : (opening ? 'bet' : 'raise')
    }
    minimum = Math.max(minimum, increment)
    current = event.to
  }
  return latest?.seat === 1 - seat ? latest.kind : null
}

function straightPotential(ranks, boardRanks) {
  const has = (set, rank) => set.has(rank === 1 ? 14 : rank)
  const outs = new Set()
  for (let start = 1; start <= 10; start += 1) {
    const window = [start, start + 1, start + 2, start + 3, start + 4]
    const missing = window.filter(rank => !has(ranks, rank))
    if (missing.length === 1 && window.some(rank => has(ranks, rank) && !has(boardRanks, rank))) {
      outs.add(missing[0])
    }
  }
  return Math.min(2, outs.size)
}

export function assessSituation(view) {
  const { holeCards, board, street, seat, button, stacks, pot, streetChips, legal, events } = view
  const [high, low] = holeCards.map(rankOf).sort((a, b) => b - a)
  const boardRanks = new Set(board.map(rankOf))
  const allRanks = new Set([...boardRanks, high, low])
  const boardHigh = Math.max(0, ...boardRanks)
  const cards = [...holeCards, ...board]
  const suited = holeCards[0][1] === holeCards[1][1]
  const preflop = street === 'preflop'
  const omaha = view.variant === 'omaha' ? assessOmaha(holeCards, board) : undefined
  const category = omaha?.category ?? (preflop ? 0 : inspectHand(cards).rank)
  const boardCategory = board.length === 5 ? inspectHand(board).rank : 0
  const topPair = high === boardHigh || low === boardHigh
  const overcards = preflop ? 0 : Number(high > boardHigh) + Number(low > boardHigh)
  const pocket = high === low
  const pairedBoard = boardRanks.size < board.length
  const boardSuit = Math.max(...[...'cdhs'].map(suit => suitCount(board, suit)))
  const connectedBoard = [...boardRanks].some(rank => boardRanks.has(rank + 1) && boardRanks.has(rank + 2))
  const texture = (Number(pairedBoard) + Number(boardSuit >= 3) + Number(connectedBoard)) / 3
  const startingStrength = omaha?.startingStrength ?? clamp(.08 + high * .028 + low * .014 + (pocket ? .26 : 0) +
    (suited ? .065 : 0) + (Math.abs(high - low) === 1 ? .05 : 0))
  const flushDraw = omaha?.flushDraw ?? (board.length > 0 && board.length < 5 && category < 6 &&
    [...'cdhs'].some(suit => suitCount(cards, suit) === 4 && suitCount(holeCards, suit) > 0))
  const straightDraw = omaha?.straightDraw ?? (board.length > 0 && board.length < 5 && category < 5
    ? straightPotential(allRanks, boardRanks) : 0)
  const ownPair = pocket || boardRanks.has(high) || boardRanks.has(low)
  const madeStrength = omaha?.madeStrength ?? clamp(categoryStrength[category] + high / 175 +
    (category === 2 && topPair ? .11 : 0) - (category === 2 && !ownPair ? .16 : 0) -
    (category > 1 && category === boardCategory ? .22 : 0))
  const relativeStrength = preflop ? startingStrength :
    clamp(madeStrength + (omaha ? 0 : overcards * .035) - texture * (category < 4 ? .085 : .035))
  const effectiveStack = Math.min(stacks[seat] + streetChips[seat], stacks[1 - seat] + streetChips[1 - seat])
  const call = legal.call ?? 0
  const pressure = events.slice(-24).filter(event => event.seat === 1 - seat &&
    event.street === street && ['bet', 'raise', 'all-in'].includes(event.type)).length
  return {
    preflop, street, startingStrength, madeStrength, relativeStrength, category, texture, pairedBoard,
    straightDraw, flushDraw, overcards: omaha ? 0 : overcards, topPair: !omaha && category === 2 && topPair,
    aceHigh: !omaha && category === 1 && high === 14, inPosition: seat === button, pot, call,
    potOdds: call / Math.max(1, pot + call), effectiveStack,
    stackToPot: effectiveStack / Math.max(1, pot), callRisk: call / Math.max(1, stacks[seat]),
    pressure: Math.min(3, pressure), wager: facingWager(view), range: legal.range, legal,
    holding: holeCards.map(card => card[0]).sort().join(''),
    ...(omaha && { signatureHoldings: holeCards.flatMap((card, index) =>
      holeCards.slice(index + 1).map(other => [card[0], other[0]].sort().join(''))) })
  }
}
