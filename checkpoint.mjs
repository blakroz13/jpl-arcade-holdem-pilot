import { blindVersion } from './blinds.mjs'
import { commentaryVersion, modes } from './commentary-content.mjs'
import { createMatch, rulesVersion } from './match.mjs'
import { historicalOpponentFor, opponentFor, roster, restoreMatchIdentity } from './player-roster.mjs'
import { createOpponent } from './play-policy.mjs'
import { validateProfile } from './opponent-profiles.mjs'
import { localId } from './local-id.mjs'

export const checkpointVersion = 1
export const preferenceVersion = 1

export const preferenceDefaults = Object.freeze({
  human: '', opponent: '', mode: 'Pub Poker', frequency: 'normal',
  mute: false, filter: true, idle: false, lore: true, extended: true,
  chipSounds: true, soundMuted: false, soundVolume: 50
})

export function validPreferences(raw) {
  const value = raw?.version === preferenceVersion ? raw : {}
  const result = { version: preferenceVersion, ...preferenceDefaults }
  if (typeof value.human === 'string' && Object.hasOwn(roster, value.human) && roster[value.human].enabled) result.human = value.human
  if (typeof value.opponent === 'string' && opponentFor(value.opponent)) result.opponent = value.opponent
  if (modes.includes(value.mode)) result.mode = value.mode
  if (['low', 'normal', 'high'].includes(value.frequency)) result.frequency = value.frequency
  for (const key of ['mute', 'filter', 'idle', 'lore', 'extended', 'chipSounds', 'soundMuted']) {
    if (typeof value[key] === 'boolean') result[key] = value[key]
  }
  if (Number.isInteger(value.soundVolume) && value.soundVolume >= 0 && value.soundVolume <= 100) result.soundVolume = value.soundVolume
  return result
}

export function newMatchRecord(identity, id = localId()) {
  return {
    id, version: checkpointVersion, rulesVersion, blindVersion,
    humanId: identity.human.id, opponentId: identity.opponent.id,
    profileVersion: identity.opponent.version, profile: identity.profile,
    difficulty: identity.difficulty
  }
}

export function makeCheckpoint(record, payload, now = Date.now()) {
  return {
    ...record, ...payload, savedAt: now, terminal: payload.engine.state.phase === 'complete',
    presentation: { version: commentaryVersion, ...payload.presentation }
  }
}

export function validateCheckpoint(checkpoint) {
  if (checkpoint?.version !== checkpointVersion || checkpoint.rulesVersion !== rulesVersion ||
      checkpoint.blindVersion !== blindVersion || checkpoint.difficulty !== 'Authentic') {
    throw new RangeError('This match uses an unsupported save, poker rules or blind version.')
  }
  if (typeof checkpoint.id !== 'string' || !checkpoint.id || !Number.isSafeInteger(checkpoint.revision) ||
      checkpoint.revision < 1 || !Number.isSafeInteger(checkpoint.savedAt) ||
      !Number.isSafeInteger(checkpoint.started) || checkpoint.started > checkpoint.savedAt ||
      !Number.isSafeInteger(checkpoint.profileVersion) || checkpoint.profileVersion < 1 ||
      !(checkpoint.humanId === null || (typeof checkpoint.humanId === 'string' && Object.hasOwn(roster, checkpoint.humanId)))) {
    throw new RangeError('Saved match metadata or identity is invalid.')
  }
  if (!checkpoint.profile || !checkpoint.opponent || !checkpoint.engine) throw new RangeError('The saved engine or opponent state is missing.')
  const storedProfile = validateProfile(checkpoint.profile)
  const currentOpponent = historicalOpponentFor(checkpoint.opponentId)
  if (!currentOpponent) throw new RangeError('The saved opponent is no longer available in this Arcade roster.')
  const identity = restoreMatchIdentity(checkpoint.opponentId, checkpoint.humanId ?? '', {
    ...storedProfile, label: currentOpponent.name
  })
  createOpponent(identity.profile, undefined, checkpoint.opponent)
  const engine = createMatch({ saved: checkpoint.engine })
  const view = engine.humanView()
  if (checkpoint.terminal !== (view.phase === 'complete')) throw new RangeError('Saved completion state is inconsistent.')
  if (checkpoint.pending !== null) {
    const { action, hand, waiting } = checkpoint.pending ?? {}
    if (view.actor !== 1 || hand !== view.completedHands + 1 || typeof waiting !== 'boolean') {
      throw new RangeError('Saved opponent action is out of turn.')
    }
    // Validate the pending action on a throwaway reconstructed match.
    engine.act(1, action)
  }
  return {
    identity, view, presentation: checkpoint.presentation?.version === commentaryVersion ? checkpoint.presentation : null
  }
}

export function completedReceipt(checkpoint) {
  const { id, humanId, opponentId, started, savedAt, profileVersion, rulesVersion: rules,
    blindVersion: blinds, difficulty, engine } = checkpoint
  const { winner, stacks, completedHands } = engine.state
  if (engine.state.phase !== 'complete' || ![0, 1].includes(winner) || stacks[winner] !== 80000) {
    throw new RangeError('Only a completed match can create a result receipt.')
  }
  return {
    version: 1, matchId: id, humanId, opponentId, startedAt: started, completedAt: savedAt,
    winner, startingStacks: [40000, 40000], finalStacks: stacks.slice(), completedHands, finalBlindLevel: engine.state.blinds.level,
    profileVersion, rulesVersion: rules, blindVersion: blinds, difficulty
  }
}

export function abandonedReceipt(checkpoint, now = Date.now()) {
  if (checkpoint.terminal) throw new RangeError('A completed match cannot be abandoned.')
  return {
    version: 1, matchId: checkpoint.id, humanId: checkpoint.humanId, opponentId: checkpoint.opponentId,
    startedAt: checkpoint.started, abandonedAt: now, completedHands: checkpoint.engine.state.completedHands
  }
}
