import { describeBestFive } from './evaluator.mjs'

const suits = {
  c: ['♣', 'clubs', 'black'], d: ['♦', 'diamonds', 'red'],
  h: ['♥', 'hearts', 'red'], s: ['♠', 'spades', 'black']
}
const names = { T: '10', J: 'Jack', Q: 'Queen', K: 'King', A: 'Ace' }

export function cardFace([rank, suit]) {
  const [symbol, name, colour] = suits[suit]
  return {
    rank: rank === 'T' ? '10' : rank, symbol, colour,
    label: `${names[rank] ?? rank} of ${name}`, court: 'JQK'.includes(rank) ? rank : null
  }
}

const number = new Intl.NumberFormat('en-AU')

export function showdownResult(view) {
  if (view.result?.reason !== 'showdown') return null
  const { winners, awards, pot } = view.result
  const hands = winners.map(seat => ({
    seat, award: awards[seat],
    ...describeBestFive(view.tabled.find(hand => hand.seat === seat).cards, view.board, view.variant)
  }))
  const details = hands.map(({ seat, award, name, description }) => {
    const hand = description.startsWith(name) ? description : `${name} (${description})`
    return `${seat === 0 ? 'You' : 'Computer'}: ${hand}, ${number.format(award)} chips`
  })
  const text = hands.length === 2
    ? `Split pot ${number.format(pot)}. ${details.join(' · ')}.`
    : `${hands[0].seat === 0 ? 'You win' : 'Computer wins'} the showdown. ${details[0]}.`
  return { hands, text }
}
