export const blindVersion = 'jpl-heads-up-1'

export const blindLevels = Object.freeze([
  [100, 200], [200, 400], [300, 600], [400, 800], [500, 1000],
  [1000, 1500], [1500, 3000], [2000, 4000], [2500, 5000], [3000, 6000],
  [4000, 8000], [5000, 10000], [10000, 20000], [15000, 30000], [20000, 40000]
].map(([small, big], index) => Object.freeze({ level: index + 1, small, big })))

export function blindsFor(completedHands) {
  if (!Number.isSafeInteger(completedHands) || completedHands < 0) {
    throw new RangeError('Completed hand count must be a non-negative integer')
  }
  return blindLevels[Math.min(Math.floor(completedHands / 10), blindLevels.length - 1)]
}
