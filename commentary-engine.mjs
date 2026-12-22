import { generalTemplates, modes } from './commentary-content.mjs'
import { localRandom } from './local-random.mjs'

const strong = /\b(?:fuck\w*|shit\w*|arse\w*|bloody|hell|bugger|cock\w*|piss\w*|dunny)\b/i
const frequencyChance = { low: .15, normal: .48, high: .9 }

export const newCommentaryRandom = localRandom

export function createCommentary({ templates = generalTemplates, random, preview = false, saved } = {}) {
  const restored = Number.isSafeInteger(saved?.tick) && saved.tick >= 0 ? saved : {}
  random ??= localRandom(restored.seed)
  const listed = value => Array.isArray(value) ? value.slice(0, 1000).filter(row =>
    Array.isArray(row) && typeof row[0] === 'string' &&
    (Number.isSafeInteger(row[1]) || Array.isArray(row[1]))) : []
  const recent = Array.isArray(restored.recent) ? restored.recent.filter(id => typeof id === 'string').slice(-4) : []
  const previous = new Map(listed(restored.previous))
  const recentEvents = new Map(listed(restored.events))
  const recentTopics = new Map(listed(restored.topics))
  const bag = new Map(listed(restored.bag).filter(([, ids]) => Array.isArray(ids)).map(([key, ids]) => [key, new Set(ids)]))
  let tick = restored.tick ?? 0
  let lastRoutine = Number.isSafeInteger(restored.routine) ? restored.routine : -4
  let lastExtended = Number.isSafeInteger(restored.extended) ? restored.extended : -10
  return {
    snapshot() {
      return {
        seed: random.snapshot?.(), tick, routine: lastRoutine, extended: lastExtended,
        recent: recent.slice(), previous: [...previous], events: [...recentEvents], topics: [...recentTopics],
        bag: [...bag].map(([key, ids]) => [key, [...ids]])
      }
    },
    pick(events, identities, settings) {
      if (!events.length) return null
      tick += 1
      if (settings.mute || !modes.includes(settings.mode)) return null
      const options = []
      for (const event of events) {
        const routine = event.priority < 7
        if (routine && (tick - lastRoutine < (settings.frequency === 'high' ? 2 : 3) ||
          tick - (recentEvents.get(event.type) ?? -Infinity) < (event.type === 'idle' ? 5 : 3) ||
          random() >= (frequencyChance[settings.frequency] ?? frequencyChance.normal))) continue
        for (const template of templates) {
          if (template.mode !== settings.mode || template.event !== event.type ||
              (template.status !== 'general' && !(preview && template.status === 'provisional')) ||
              (template.seatReaction ? !event.character ||
                (template.speaker !== identities.human.id && template.speaker !== identities.opponent.id) :
                template.characterEvent ? event.character !== template.speaker :
                template.speaker !== 'table' && template.speaker !== identities.opponent.id) ||
              (template.target && template.target !== identities.human.id) ||
              (template.actor === 'speaker' && event.actor !== 1) ||
              (template.extended && (tick - lastExtended < 7 || random() > .45)) ||
              (template.topic && tick - (recentTopics.get(template.topic) ?? -Infinity) < 4) ||
              recent.includes(template.id) ||
              tick - (previous.get(template.id) ?? -Infinity) <= template.cooldown) continue
          const source = settings.filter ? template.clean ?? template.text : template.text
          if ((settings.filter || settings.mode === 'Professional' || settings.mode === 'Friendly') && strong.test(source)) continue
          const variables = {
            actor: event.actor === 0 ? 'Your seat' : identities.opponent.name,
            hand: event.hand, level: event.level, streak: event.streak,
            wins: event.wins, losses: event.losses, count: event.count
          }
          if ([...source.matchAll(/\{(\w+)\}/g)].some(([, key]) => variables[key] == null && !template.parts?.[key]?.length)) continue
          const rank = event.priority + (template.speaker === 'table' ? 0 : 1) + Number(Boolean(template.target)) +
            Number(Boolean(event.streak >= 3 && template.event.endsWith('-streak'))) + Number(Boolean(template.seatReaction))
          const key = [template.mode, template.event, template.speaker, template.target].join('|')
          options.push({ template, source, variables, rank, routine, event, key })
        }
      }
      if (!options.length) return null
      const best = Math.max(...options.map(option => option.rank))
      const ranked = options.filter(option => option.rank === best)
      // A pool exhausts its unplayed lines before it reuses an earlier one.
      const unused = ranked.filter(option => !bag.get(option.key)?.has(option.template.id))
      const pool = unused.length ? unused : ranked
      if (!unused.length) for (const { key } of ranked) bag.delete(key)
      let remaining = random() * pool.reduce((sum, option) => sum + option.template.weight, 0)
      const choice = pool.find(option => (remaining -= option.template.weight) < 0) ?? pool.at(-1)
      const { template, source, variables, routine, event, key } = choice
      const text = source.replace(/\{(\w+)\}/g, (_, name) => {
        if (variables[name] == null) {
          const parts = template.parts[name]
          variables[name] = parts[Math.floor(random() * parts.length)]
        }
        return variables[name]
      })
      if (!bag.has(key)) bag.set(key, new Set())
      bag.get(key).add(template.id)
      if (routine) lastRoutine = tick
      if (template.extended) lastExtended = tick
      recentEvents.set(event.type, tick)
      if (template.topic) recentTopics.set(template.topic, tick)
      previous.set(template.id, tick)
      recent.push(template.id)
      if (recent.length > 4) recent.shift()
      return Object.freeze({ id: template.id, speaker: template.speaker, text, extended: Boolean(template.extended) })
    }
  }
}
