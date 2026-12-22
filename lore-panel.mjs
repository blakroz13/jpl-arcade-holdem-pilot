import { createLoreEngine } from './lore-engine.mjs'
import { paintAvatar } from './opponent-picker.mjs'
import { roster } from './player-roster.mjs'

const messages = {
  'karl-away': 'Karl has wandered off between hands.',
  'chip-cameo': ' tipped the display stack. Your chip count stays the same.',
  'rob-thinks': 'Rob is taking an extended moment to think.'
}

export function mountLore({ commentary, definitions, random, buffered = false } = {}) {
  const get = id => document.getElementById(id)
  const section = get('lore-effect')
  const enabled = get('lore-enabled')
  const extended = get('lore-extended')
  const motion = matchMedia('(prefers-reduced-motion: reduce)')
  const opponentAvatar = get('opponent-avatar')
  const chips = get('lore-chips')
  get('lore-settings').hidden = false
  let pending, displayed
  function draw(event) {
      displayed = event
      section.hidden = !event
      opponentAvatar.classList.toggle('portrait-away', event?.id === 'karl-away')
      chips.classList.toggle('cosmetic-tipped', event?.id === 'chip-cameo')
      chips.classList.toggle('cosmetic-fall', event?.id === 'chip-cameo' && !event.reduced)
      if (!event) {
        if (document.activeElement === get('lore-skip')) get('status').focus()
        return
      }
      const person = roster[event.character]
      get('lore-message').textContent = event.id === 'chip-cameo' ? person.name + messages[event.id] : messages[event.id]
      get('lore-skip').textContent = event.skip
      paintAvatar(get('lore-avatar'), person)
  }
  const engine = createLoreEngine({
    definitions, random,
    settings: () => ({ enabled: enabled.checked, extended: extended.checked, reduced: motion.matches }),
    present(event, announce = true) {
      pending = event
      if (!buffered || !event || displayed?.id === event.id) draw(event)
      if (event && announce) commentary?.lore(event.id, event.character, !buffered)
    },
    returned(event) {
      commentary?.lore('karl-return', event.character)
    }
  })
  get('lore-skip').addEventListener('click', () => engine.dismiss())
  for (const control of [enabled, extended, motion]) control.addEventListener('change', () => engine.settingsChanged())
  return { ...engine, flush: () => { if (pending !== displayed) draw(pending) } }
}
