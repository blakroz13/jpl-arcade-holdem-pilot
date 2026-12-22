const ranks = '23456789TJQKA'
const suits = 'cdhs'

export const standardDeck = Object.freeze(
  Array.from(suits).flatMap(suit => Array.from(ranks, rank => rank + suit))
)
const validCards = new Set(standardDeck)

export function copyDeck(cards) {
  if (!Array.isArray(cards) || cards.length !== 52 ||
      new Set(cards).size !== 52 || !cards.every(card => validCards.has(card))) {
    throw new RangeError('Expected a complete standard deck of distinct cards')
  }
  return cards.slice()
}

export function randomIndex(size, random) {
  if (!random) {
    const sample = new Uint32Array(1)
    const limit = 2 ** 32 - (2 ** 32 % size)
    do {
      globalThis.crypto.getRandomValues(sample)
    } while (sample[0] >= limit)
    return sample[0] % size
  }
  const sample = random()
  if (!Number.isFinite(sample) || sample < 0 || sample >= 1) {
    throw new RangeError('Random source must return a value in [0, 1)')
  }
  return Math.floor(sample * size)
}

export function shuffleDeck(random) {
  const cards = standardDeck.slice()
  for (let index = cards.length - 1; index > 0; index -= 1) {
    const other = randomIndex(index + 1, random)
    const card = cards[index]
    cards[index] = cards[other]
    cards[other] = card
  }
  return cards
}
