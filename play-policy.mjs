import { assessSituation, clamp } from './opponent-assessment.mjs'
import { profiles, validateProfile } from './opponent-profiles.mjs'
import { localRandom } from './local-random.mjs'

export const defaultProfile = profiles.find(profile => profile.id === 'selective')

// Stable comparator for regression and paired simulations.
export function baselinePolicy(view) {
  const s = assessSituation(view)
  if (s.legal.actions.includes('fold') && s.relativeStrength < .30 + s.potOdds + s.callRisk * .22) {
    return { type: 'fold' }
  }
  if (s.range && s.relativeStrength >= .65) {
    return sizedAction(view, s, .55)
  }
  return passive(s.legal.actions)
}

function passive(actions) {
  if (actions.includes('check')) return { type: 'check' }
  if (actions.includes('call')) return { type: 'call' }
  throw new RangeError('Opponent policy requires an active seat with a legal decision')
}

function sizedAction(view, situation, fraction) {
  const { range, pot, call, legal } = situation
  const target = view.streetChips[view.seat] + call + Math.round((pot + call) * fraction)
  return {
    type: legal.actions.includes('bet') ? 'bet' : 'raise',
    to: clamp(target, range.minTo, range.maxTo)
  }
}

function choose(view, profile, random, adaptation) {
  const s = assessSituation(view)
  const { actions } = s.legal
  const p = profile
  const signature = action => (p.signatureHands.find(hand => hand.action === action && s.preflop &&
    (s.signatureHoldings ? s.startingStrength >= .43 && s.signatureHoldings.includes(hand.holding)
      : hand.holding === s.holding))?.weight ?? 0) * (s.signatureHoldings ? .4 : 1)
  const raisingPreference = signature('raise')
  const draw = (s.flushDraw ? .23 * p.flushChasing : 0) +
    s.straightDraw * .125 * p.straightChasing
  const position = (s.inPosition ? .13 : -.055) * p.positionAwareness
  const selection = s.preflop ? (.5 - p.handSelection) * .29 : 0
  const signatureContinue = .27 * signature('continue') + .11 * raisingPreference
  const strategicRead = s.preflop ? 0 : p.skill *
    ((s.category >= 4 ? .06 : 0) - s.texture * .055)
  const continuation = s.relativeStrength + selection + position + draw + strategicRead +
    signatureContinue + (s.aceHigh ? .29 * p.aceHighCalling : 0) + (s.topPair ? .23 * p.topPairCalling : 0) +
    .25 * (p.calling - .5) - .20 * (p.folding - .5) + adaptation.call +
    Math.max(0, s.relativeStrength - .68) * .8
  const price = .40 + (s.potOdds - .2) * (.65 + p.potOddsAwareness * 1.2) +
    s.callRisk * (.22 + p.stackAwareness * .30) * (1 - p.riskTolerance * .83) +
    s.pressure * .035 * p.skill
  // Target affordable defence with credible holdings. Older saved profiles default to zero.
  const defence = s.call && s.call < view.stacks[view.seat] && p.wagerDefence *
    clamp((.45 - s.potOdds) / .25) * clamp((.5 - s.callRisk) / .43) *
    clamp((s.relativeStrength + draw + .13 * (Number(s.aceHigh) + Number(s.topPair)) - .16) / .34) *
    (.24 + Math.max(0, adaptation.call))
  // A minimum increment can still be expensive after a large previous wager.
  const minSize = s.wager === 'minimum-bet' ? 1 : s.wager === 'minimum-raise' ? .88 : 0
  const modest = s.wager === 'bet' ? .25 * clamp((.30 - s.potOdds) / .12) :
    s.wager === 'raise' ? .16 * clamp((.27 - s.potOdds) / .12) : 0
  const stackPrice = s.call / Math.max(1, Math.min(s.effectiveStack, view.stacks[view.seat]))
  const affordable = clamp((.43 - s.potOdds) / .23) * clamp((.46 - stackPrice) / .29)
  const drawPotential = Math.max(draw, s.flushDraw ? .25 : s.straightDraw ? .16 + .03 * s.straightDraw : 0)
  const credible = clamp((s.relativeStrength + drawPotential + .09 * (Number(s.aceHigh) + Number(s.topPair)) -
    (s.preflop ? .31 : .18)) / (s.preflop ? .21 : .22))
  const minimumDefence = p.minimumDefence * minSize * affordable * credible
  const affordableDefence = minimumDefence + p.minimumDefence * modest * affordable * credible
  const variation = .045 + .36 * (1 - p.consistency)
  const willingness = continuation + defence + affordableDefence * (.72 + Math.max(0, adaptation.call)) -
    price + (random() - .5) * variation
  if (actions.includes('fold') && willingness < 0) return { type: 'fold' }

  const strength = s.relativeStrength + selection * .55 + strategicRead
  const value = clamp((strength - .35) * 1.28)
  const plausibility = clamp(.63 + position - s.pressure * .11 - s.texture * .18 -
    s.callRisk * .39 + p.skill * (s.overcards ? .12 : 0))
  const bluff = p.bluffing * plausibility * (1 - value)
  const aggression = clamp(.07 + p.aggression * (.48 * value + .58 * bluff + draw * .7) +
    value * .24 + position * .55 + raisingPreference * .46 + adaptation.bluff +
    minimumDefence * Math.max(0, p.aggression - .5) * .36, 0, .94)
  // Consistency reduces movement around the value-aggression threshold.
  const aggressionRoll = .5 + (random() - .5) * (1 - p.consistency * .58)
  if (s.range && aggressionRoll < aggression) {
    const short = s.stackToPot < 1.8
    const shove = short && actions.includes('all-in') && s.stackToPot < .7 + p.stackAwareness &&
      strength + draw + p.riskTolerance * .20 > .68
    if (shove) return { type: 'all-in' }
    const fraction = clamp(.19 + p.betSizing * .89 + value * .24 -
      s.texture * p.skill * .12 - (short ? p.stackAwareness * .17 : 0), .22, 1.5)
    return sizedAction(view, s, fraction)
  }
  if (!s.range && actions.includes('all-in') && s.legal.allInTo > view.streetChips[view.seat] + s.call &&
      aggressionRoll < aggression && strength + draw + p.riskTolerance * .2 > .65) {
    return { type: 'all-in' }
  }
  return passive(actions)
}

// Maintain only public action summaries, scoped to one match.
export function createOpponent(profile = defaultProfile, random, saved) {
  const strategy = validateProfile(profile)
  if (saved && (!Number.isSafeInteger(saved.hand) || saved.hand < -1 ||
      !Number.isSafeInteger(saved.cursor) || saved.cursor < 0 ||
      !Number.isSafeInteger(saved.samples) || saved.samples < 0 || saved.samples > 20 ||
      [saved.aggression, saved.folds].some(value => !Number.isFinite(value) || value < 0 || value > 1) ||
      !Number.isInteger(saved.seed))) throw new RangeError('Saved opponent observations are invalid.')
  const stream = random ?? localRandom(saved?.seed)
  let hand = saved?.hand ?? -1
  let cursor = saved?.cursor ?? 0
  let aggression = saved?.aggression ?? .32
  let folds = saved?.folds ?? .2
  let samples = saved?.samples ?? 0
  function observe(view) {
    if (!strategy.adaptability) return
    const handNumber = view.completedHands - Number(Boolean(view.result))
    if (handNumber !== hand) {
      hand = handNumber
      cursor = 0
    }
    for (const event of view.events.slice(cursor)) {
      if (event.seat === view.seat || !['bet', 'raise', 'all-in', 'fold', 'call', 'check'].includes(event.type)) continue
      aggression = aggression * .88 + Number(['bet', 'raise', 'all-in'].includes(event.type)) * .12
      folds = folds * .88 + Number(event.type === 'fold') * .12
      samples = Math.min(20, samples + 1)
    }
    cursor = view.events.length
  }
  function decide(view) {
    observe(view)
    const weight = strategy.adaptability * Math.min(1, samples / 8)
    return choose(view, strategy, stream, {
      call: clamp((aggression - .32) * .19, -.08, .08) * weight,
      bluff: clamp((folds - .2) * .28, -.08, .08) * weight
    })
  }
  return Object.assign(decide, { observe, snapshot: () => ({ hand, cursor, aggression, folds, samples, seed: stream.snapshot?.() }) })
}

export function playPolicy(view, random = Math.random) {
  return choose(view, defaultProfile, random, { call: 0, bluff: 0 })
}
