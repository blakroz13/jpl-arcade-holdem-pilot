export const profileVersion = 1

// Each scalar is independent and normalised to [0, 1].
export const profileDefaults = Object.freeze({
  handSelection: .55, aggression: .5, bluffing: .3, calling: .5, folding: .5,
  straightChasing: .45, flushChasing: .45, riskTolerance: .5, positionAwareness: .55,
  potOddsAwareness: .55, betSizing: .5, stackAwareness: .55, skill: .55,
  consistency: .55, adaptability: .35, aceHighCalling: 0, topPairCalling: 0, wagerDefence: 0, minimumDefence: 0
})

export function validateProfile(input) {
  if (input?.version !== profileVersion) throw new RangeError('Opponent profile version must be 1')
  if (typeof input.id !== 'string' || !/^[a-z][a-z0-9-]*$/.test(input.id) ||
      typeof input.label !== 'string' || !input.label.trim()) {
    throw new TypeError('Opponent profile requires a lowercase identifier and a display label')
  }
  const allowed = new Set(['version', 'id', 'label', 'signatureHands', ...Object.keys(profileDefaults)])
  for (const key of Object.keys(input)) {
    if (!allowed.has(key)) throw new TypeError(`Unknown strategic parameter: ${key}`)
  }
  const profile = { ...profileDefaults, signatureHands: [], ...input }
  for (const key of Object.keys(profileDefaults)) {
    if (!Number.isFinite(profile[key]) || profile[key] < 0 || profile[key] > 1) {
      throw new RangeError(`${key} must be a number from 0 to 1`)
    }
  }
  if (!Array.isArray(profile.signatureHands)) throw new TypeError('signatureHands must be an array')
  const seen = new Set()
  profile.signatureHands = Object.freeze(profile.signatureHands.map(entry => {
    const { holding, action, weight } = entry ?? {}
    if (typeof holding !== 'string' || !/^[2-9TJQKA]{2}$/.test(holding) || !['continue', 'raise'].includes(action) ||
        !Number.isFinite(weight) || weight < 0 || weight > 1) {
      throw new RangeError('Signature preferences require two ranks, continue or raise, and weight from 0 to 1')
    }
    const key = [...holding].sort().join('') + ':' + action
    if (seen.has(key)) throw new RangeError(`Duplicate signature preference for ${holding} and ${action}`)
    seen.add(key)
    return Object.freeze({ holding: [...holding].sort().join(''), action, weight })
  }))
  return Object.freeze(profile)
}

export const profiles = Object.freeze([
  { id: 'loose-caller', label: 'Loose Caller', handSelection: .12, aggression: .67, bluffing: .9, calling: .93, folding: .16, riskTolerance: .75, wagerDefence: .9 },
  { id: 'draw-chaser', label: 'Draw Chaser', calling: .79, folding: .33, straightChasing: .97, flushChasing: .98, riskTolerance: .66, potOddsAwareness: .24, wagerDefence: .76 },
  { id: 'ace-pair-caller', label: 'Ace & Pair Caller', calling: .56, aceHighCalling: .94, topPairCalling: .92, wagerDefence: .87 },
  { id: 'disciplined', label: 'Disciplined', handSelection: .72, aggression: .48, bluffing: .06, calling: .44, folding: .70, straightChasing: .3, flushChasing: .32, riskTolerance: .38, skill: .75, consistency: .79 },
  { id: 'selective', label: 'Selective Bluffer', handSelection: .63, aggression: .59, bluffing: .42, calling: .5, folding: .52, skill: .73 },
  { id: 'calculated', label: 'Calculated', handSelection: .7, aggression: .61, calling: .66, folding: .41, positionAwareness: .98, potOddsAwareness: .98, betSizing: .42, stackAwareness: .95, skill: .88, riskTolerance: .51 },
  { id: 'pressure', label: 'Pressure Raiser', handSelection: .1, aggression: .96, bluffing: .92, calling: .47, folding: .35, riskTolerance: .72, betSizing: .72 },
  { id: 'overbet', label: 'Big Sizer', handSelection: .34, aggression: .86, bluffing: .66, calling: .35, folding: .47, riskTolerance: .97, betSizing: .98, stackAwareness: .82 },
  { id: 'short-stack', label: 'Short-Stack Charger', handSelection: .16, aggression: .81, bluffing: .51, calling: .85, folding: .19, riskTolerance: .86, betSizing: .34, stackAwareness: .99 },
  { id: 'ten-five', label: 'Ten-Five Raiser', handSelection: .53, signatureHands: [{ holding: 'T5', action: 'raise', weight: .95 }] },
  { id: 'six-nine', label: 'Six-Nine Player', handSelection: .63, signatureHands: [{ holding: '69', action: 'continue', weight: .95 }] },
  { id: 'steady', label: 'Steady', handSelection: .69, aggression: .48, bluffing: .16, calling: .48, folding: .60, skill: .72, consistency: .98 }
].map(profile => validateProfile({ version: profileVersion, ...profile })))
