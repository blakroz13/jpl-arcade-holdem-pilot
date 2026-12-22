import { initials, opponents, randomOpponent, roster } from './player-roster.mjs'
import { presentation } from './presentation.mjs'

export const neutralMonologue = 'I’m ready when the cards are.'
export function monologueFor(id, local = presentation.monologues) {
  return local[id] ?? neutralMonologue
}

export function paintAvatar(node, player) {
  node.replaceChildren()
  const path = presentation.portraits[player.id] ?? player.avatar
  if (path) {
    const image = document.createElement('img')
    image.alt = ''
    image.src = path
    image.addEventListener('error', () => {
      if (image.parentNode === node) node.textContent = initials(player.name)
    }, { once: true })
    node.append(image)
  } else {
    node.textContent = initials(player.name)
  }
}

export function initialisePicker({ group, human, humanAvatar, random, confirmation, start }) {
  let selected
  const controls = new Map()
  const records = new Map()
  for (const player of Object.values(roster)) if (player.enabled) human.add(new Option(player.name, player.id))
  human.addEventListener('change', () => paintAvatar(humanAvatar, roster[human.value] ?? { name: 'Guest' }))
  for (const player of opponents) {
    const option = document.createElement('label')
    option.className = 'opponent-option'
    const input = document.createElement('input')
    input.type = 'radio'
    input.name = 'opponent'
    input.value = player.id
    input.setAttribute('aria-label', player.nickname ? `${player.name} (${player.nickname})` : player.name)
    const tile = document.createElement('span')
    tile.className = 'opponent-tile'
    const avatar = document.createElement('span')
    avatar.className = 'avatar'
    avatar.setAttribute('aria-hidden', 'true')
    paintAvatar(avatar, player)
    const text = document.createElement('span')
    const name = document.createElement('strong')
    name.textContent = player.nickname ? `${player.name} · ${player.nickname}` : player.name
    const description = document.createElement('span')
    description.className = 'opponent-description'
    description.textContent = monologueFor(player.id)
    text.append(name, description)
    const record = document.createElement('span')
    record.className = 'opponent-local-record'
    record.hidden = true
    record.id = 'local-record-' + player.id
    text.append(record)
    records.set(player.id, record)
    tile.append(avatar, text)
    option.append(input, tile)
    controls.set(player.id, input)
    group.append(option)
    input.addEventListener('change', () => select(player))
  }
  function select(player) {
    selected = player.id
    controls.get(selected).checked = true
    confirmation.textContent = `Opponent selected: ${player.name}`
    start.disabled = false
  }
  random.addEventListener('click', () => select(randomOpponent()))
  return {
    updateRecords(label) {
      for (const [id, record] of records) {
        record.textContent = label ? label(id) : ''
        record.hidden = !label
        if (label) controls.get(id).setAttribute('aria-describedby', record.id)
        else controls.get(id).removeAttribute('aria-describedby')
      }
    },
    read: () => ({ opponent: selected ?? '', human: human.value }),
    restore({ opponent, human: identity }) {
      human.value = identity
      paintAvatar(humanAvatar, roster[identity] ?? { name: 'Guest' })
      const player = opponents.find(entry => entry.id === opponent)
      if (player) select(player)
      else {
        selected = undefined
        for (const control of controls.values()) control.checked = false
        confirmation.textContent = 'Choose a player or select a random opponent.'
        start.disabled = true
      }
    }
  }
}
