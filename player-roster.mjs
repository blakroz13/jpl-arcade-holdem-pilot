import { profiles, validateProfile } from './opponent-profiles.mjs'
import { defaultVariant, variantFor } from './variants.mjs'
import { historicalSpeedbumps, publicPlayers, rosterVersion } from './public-roster.mjs'

const mappings = {
  '4aaf8e7e-b48e-fddc-6e7c-dcbfeef10a13': ['loose-caller', 'Calls light and mixes in plenty of bluffs.'],
  '1a64c572-606c-75aa-8206-5d98969117d3': ['draw-chaser', 'Happy to chase a straight or a flush.'],
  '90bc3b75-00cb-3a7a-d02d-6fda25a1c90d': ['ace-pair-caller', 'Gives Ace-high and top pair a second look.'],
  '5f4c11ab-ebd4-b4ad-5de9-b1b2b25ed912': ['disciplined', 'Disciplined and generally bets for value.'],
  '83ce42aa-2a38-6498-3071-a27c745aafb3': ['selective', 'Solid play with a well-chosen bluff.'],
  '1e1b7256-2af7-5bd1-2af7-d36570710380': ['calculated', 'Pays close attention to position and pot odds.'],
  '55d919b8-0d13-c8d3-73d4-c07b5ad72500': ['pressure', 'Applies pressure with frequent raises.', 'provisional'],
  '7d6c463b-ba5c-f211-cd03-633c5187610e': ['overbet', 'Leans towards bigger bets and raises.', 'provisional'],
  'c45ded2d-f7db-c1a6-4110-206a90f3ed38': ['short-stack', 'Wide calls and short-stack pressure.', 'provisional'],
  '898948be-42af-903f-b866-5dd4e44e5f87': ['ten-five', 'Ten-five can bring out a raise.'],
  '3c1b4e9e-9f11-b7ca-0dd7-57be345f0636': ['six-nine', 'Gives six-nine more chances to see a flop.'],
  'ec538cb2-58eb-1990-e397-7286977c9ec1': ['steady', 'Steady decisions with less variation.']
}

export const roster = Object.freeze(Object.fromEntries(publicPlayers.map(([id, name]) =>
  [id, Object.freeze({ id, name, nickname: null, avatar: null, enabled: historicalSpeedbumps[id] !== false })])))

const identities = Object.values(roster)
if (identities.length !== publicPlayers.length || Object.keys(mappings).some(id => !roster[id])) {
  throw new Error('Arcade roster contains duplicate or unmatched player IDs')
}
const minimumDefenceByArchetype = {
  'loose-caller': 1, 'draw-chaser': .97, 'ace-pair-caller': .97,
  disciplined: .25, steady: .32, selective: .47, calculated: .50,
  pressure: .65, overbet: .59, 'short-stack': .57, 'ten-five': .46, 'six-nine': .44
}
const strategy = Object.freeze(Object.fromEntries(identities.map(({ id, name }) => {
  const [archetype, description, status = 'approved'] = mappings[id] ??
    ['selective', 'Balanced setup for local playtesting.', 'provisional']
  const base = profiles.find(profile => profile.id === archetype)
  const profile = validateProfile({ ...base, minimumDefence: minimumDefenceByArchetype[archetype], id: 'player-' + id, label: name })
  return [id, Object.freeze({ archetype, description, status, version: 3, profile })]
})))

const historicalOpponents = Object.freeze(identities.map(player => Object.freeze({
  ...player, ...strategy[player.id]
})))
export const opponents = Object.freeze(historicalOpponents.filter(player => player.enabled))

export function opponentFor(id) {
  return opponents.find(player => player.id === id)
}

export function historicalOpponentFor(id) {
  return historicalOpponents.find(player => player.id === id)
}

export function randomOpponent(random = Math.random) {
  const sample = random()
  if (!Number.isFinite(sample) || sample < 0 || sample >= 1) throw new RangeError('Random selection requires a value in [0, 1)')
  return opponents[Math.floor(sample * opponents.length)]
}

export const guest = Object.freeze({ id: null, name: 'Guest', nickname: null, avatar: null })

export function snapshotMatch(opponentId, humanId = '', proposed, variant = defaultVariant) {
  return makeSnapshot(opponentFor(opponentId), humanId, proposed, false, variant)
}

export function restoreMatchIdentity(opponentId, humanId, proposed, variant = defaultVariant) {
  return makeSnapshot(historicalOpponentFor(opponentId), humanId, proposed, true, variant)
}

function makeSnapshot(opponent, humanId, proposed, restoring, variant) {
  const human = humanId ? roster[humanId] : guest
  if (!opponent || !human?.name || (!restoring && human.id && !human.enabled)) {
    throw new RangeError('Choose a verified syndicate opponent and a member identity or Guest')
  }
  const profile = validateProfile(proposed ?? opponent.profile)
  if (profile.id !== opponent.profile.id || profile.label !== opponent.profile.label) {
    throw new RangeError('Profile does not belong to the selected opponent')
  }
  return Object.freeze({ rosterVersion, difficulty: 'Authentic', human, opponent, profile, variant: variantFor(variant).id })
}

export function initials(name) {
  return name.trim().split(/\s+/).slice(0, 2).map(word => Array.from(word)[0]).join('').toUpperCase()
}
