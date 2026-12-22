import { roster } from './player-roster.mjs'
import { localRandom } from './local-random.mjs'

const ids = Object.fromEntries(Object.values(roster).map(player => [player.name, player.id]))

export const loreDefinitions = Object.freeze([
  { id: 'karl-away', phase: 'between-hands', eligible: [ids.Karl], probability: .11,
    cooldown: 4, maximum: 1, duration: 2200, skip: 'Call Karl Back',
    static: 'Away badge', commentary: ['karl-away', 'karl-return'] },
  { id: 'chip-cameo', phase: 'between-hands', eligible: [ids.Adam, ids.Keith], share: .70,
    probability: .16, cooldown: 4, maximum: 1, duration: 1650, skip: 'Dismiss cameo',
    static: 'Tipped stack graphic', commentary: ['chip-cameo'] },
  { id: 'rob-thinks', phase: 'opponent-decision', eligible: [ids.Rob], probability: .09,
    cooldown: 4, maximum: 2, duration: 2800, skip: 'Skip wait',
    static: 'Thinking label', commentary: ['rob-thinks'] }
].map(entry => Object.freeze({ ...entry, eligible: Object.freeze(entry.eligible),
  commentary: Object.freeze(entry.commentary), approval: 'public' })))

export function createLoreEngine({
  definitions = loreDefinitions, random,
  schedule = setTimeout, cancel = clearTimeout, present, returned = () => {},
  settings = () => ({ enabled: true, extended: true, reduced: false })
} = {}) {
  const times = new Map()
  let active, betweenHand, lastOffered, identities
  let stream = random ?? localRandom()

  function conclude(token, release) {
    if (active !== token) return
    active = null
    cancel(token.timer)
    present(null)
    if (release && token.event.id === 'karl-away') returned(token.event)
    if (release) token.resume?.()
  }

  function trigger(definition, characters, hand, resume) {
    const last = times.get(definition.id)
    if (!characters.length || (last && (last.count >= definition.maximum || hand - last.hand < definition.cooldown)) ||
        stream() >= definition.probability) return null
    times.set(definition.id, { count: (last?.count ?? 0) + 1, hand })
    const character = characters.length === 1 ? characters[0] : characters[Math.floor(stream() * characters.length)]
    const event = Object.freeze({ ...definition, character, hand, reduced: settings().reduced })
    const token = { event, resume, timer: null }
    active = token
    token.timer = schedule(() => conclude(token, true), event.duration)
    present(event)
    return () => conclude(token, false)
  }

  return {
    reset(match, saved) {
      if (active) conclude(active, false)
      identities = match
      betweenHand = Number.isSafeInteger(saved?.betweenHand) ? saved.betweenHand : null
      lastOffered = Number.isSafeInteger(saved?.lastOffered) ? saved.lastOffered : null
      times.clear()
      if (!random) {
        try { stream = localRandom(saved?.seed) } catch { stream = localRandom() }
      }
      if (Array.isArray(saved?.times)) for (const row of saved.times) {
        if (!Array.isArray(row)) continue
        const [id, value] = row
        const def = definitions.find(item => item.id === id)
        if (def && Number.isSafeInteger(value?.hand) && value.hand > 0 &&
            Number.isSafeInteger(value.count) && value.count > 0 && value.count <= def.maximum) times.set(id, value)
      }
    },
    snapshot: () => ({ betweenHand, lastOffered, times: structuredClone([...times]), seed: stream.snapshot?.() }),
    read({ phase, completedHands, humanChips }) {
      if (phase !== 'between-hands') {
        if (active?.event.phase === 'between-hands') conclude(active, false)
        return
      }
      if (betweenHand === completedHands) return
      betweenHand = completedHands
      if (!settings().enabled || active || !identities || completedHands < 1) return
      for (const definition of definitions.filter(entry => entry.phase === 'between-hands')) {
        const characters = definition.share
          ? definition.eligible.filter(id => humanChips >= definition.share * 80000 &&
            id !== identities.human.id && id !== identities.opponent.id)
          : definition.eligible.filter(id => id === identities.opponent.id)
        if (trigger(definition, characters, completedHands)) break
      }
    },
    defer({ hand, resume }) {
      if (!settings().enabled || !settings().extended || active || lastOffered === hand) return null
      const definition = definitions.find(entry => entry.phase === 'opponent-decision' &&
        entry.eligible.includes(identities?.opponent.id))
      if (!definition) return null
      lastOffered = hand
      return trigger(definition, [identities.opponent.id], hand, resume)
    },
    dismiss() { if (active) conclude(active, true) },
    settingsChanged() {
      if (!settings().enabled || (active?.event.phase === 'opponent-decision' && !settings().extended)) {
        if (active) conclude(active, true)
      } else if (active && settings().reduced !== active.event.reduced) {
        active.event = Object.freeze({ ...active.event, reduced: settings().reduced })
        present(active.event, false)
      }
    }
  }
}
