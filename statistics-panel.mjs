import { deriveStatistics, rankingMinimum } from './arcade-statistics.mjs'
import { paintAvatar } from './opponent-picker.mjs'
import { opponents, roster } from './player-roster.mjs'
import { variantFor } from './variants.mjs'

const number = new Intl.NumberFormat('en-AU', { maximumFractionDigits: 1 })
const dates = new Intl.DateTimeFormat('en-AU', { dateStyle: 'medium', timeStyle: 'short' })
const fmt = value => value == null ? 'Unavailable' : number.format(value)
const nameOf = id => id === null || id === '' ? 'Guest' : roster[id]?.name ?? 'Former Arcade opponent'
const percent = value => value == null ? '—' : fmt(value * 100) + '%'
const when = value => value == null ? 'Date unavailable' : dates.format(value)
const size = 20

export const streakLabel = streak => streak ? `${streak.length} ${streak.outcome === 'Win' ? 'win' : 'loss'} streak` : ''
const signed = new Intl.NumberFormat('en-AU', { signDisplay: 'exceptZero' })
export function netChipLabel(record) {
  if (!record?.netSamples) return record?.completed ? 'Unavailable' : '—'
  return signed.format(record.netChips) +
    (record.netSamples < record.completed ? ` (${record.netSamples} of ${record.completed} matches)` : '')
}

export function recordLabel(record) {
  if (!record?.completed) return 'Not played yet'
  return `${record.wins} W · ${record.losses} L${record.current?.length > 1 ? ' · ' + streakLabel(record.current) : ''}`
}

function element(tag, value, className) {
  const node = document.createElement(tag)
  if (className) node.className = className
  if (value !== undefined) node.textContent = value
  return node
}

function facts(values) {
  const list = element('dl', undefined, 'records-facts')
  for (const [label, value] of values) {
    const cell = element('div')
    cell.append(element('dt', label), element('dd', value))
    list.append(cell)
  }
  return list
}

function rankingText(rows, byWinRate = false) {
  return rows.length ? rows.map(row =>
    `${nameOf(row.id)} (${row.completed} played${byWinRate ? ', ' + percent(row.winRate) : ''})`
  ).sort((a, b) => a.localeCompare(b, 'en-AU')).join(' · ') : byWinRate ? `Needs ${rankingMinimum} matches against an opponent` : '—'
}

const recent = metric => metric.recent ? `${metric.recent.outcome} · ${when(metric.recent.at)}` :
  metric.undated ? 'Unavailable' : '—'
const streak = (metric, value) => metric.undated ? 'Unavailable' : (value || '—')
const hands = metric => !metric.completed ? '—' : !metric.handSamples ? 'Unavailable' :
  fmt(metric.hands) + (metric.handSamples < metric.completed ? ` (${metric.handSamples} of ${metric.completed} matches)` : '')

export function createStatisticsPanel() {
  const find = id => document.getElementById(id)
  const dialog = find('statistics-dialog')
  const identity = find('statistics-identity')
  const opponent = find('statistics-opponent')
  const variant = find('statistics-variant')
  const sort = find('statistics-sort')
  const filter = find('history-filter')
  const previous = find('history-previous')
  const next = find('history-next')
  let page = 0
  let data
  let unavailable = false
  let requestedOpponent
  identity.add(new Option('Guest', ''))
  opponent.add(new Option('All opponents', ''))
  for (const player of Object.values(roster)) identity.add(new Option(player.name, player.id))
  for (const player of opponents) opponent.add(new Option(player.name, player.id))

  function render() {
    const alert = find('statistics-notice')
    alert.textContent = unavailable ? 'Local Arcade records could not be read. Reopen this screen to retry.' :
      !data ? 'Reading local Arcade receipts…' : data.invalid || data.duplicates
        ? `${data.invalid} invalid or conflicting and ${data.duplicates} duplicate receipts excluded. Stored receipts were preserved.` : ''
    const content = find('statistics-content')
    content.hidden = !data || unavailable
    if (content.hidden) return
    const personal = data.forVariant(variant.value).forIdentity(identity.value)
    const metric = personal.overall
    find('statistics-overall').replaceChildren(facts([
      ['Completed', fmt(metric.completed)], ['Won', fmt(metric.wins)], ['Lost', fmt(metric.losses)],
      ['Win rate', percent(metric.winRate)], ['Abandoned', fmt(metric.abandoned)],
      ['Current streak', streak(metric, streakLabel(metric.current))],
      ['Longest wins', streak(metric, fmt(metric.longestWin))], ['Longest losses', streak(metric, fmt(metric.longestLoss))],
      ['Completed hands', hands(metric)], ['Average hands per match', fmt(metric.averageHands)],
      ['Net chips', netChipLabel(metric)],
      ['Most played', rankingText(personal.mostPlayed)],
      ['Highest win rate', rankingText(personal.highest, true)], ['Lowest win rate', rankingText(personal.lowest, true)],
      ['Most recent result', recent(metric)]
    ]))

    const noRecord = {
      completed: 0, wins: 0, losses: 0, abandoned: 0, winRate: null, recent: null, longestWin: 0, longestLoss: 0
    }
    const nameOrder = (a, b) => a.player.name.localeCompare(b.player.name, 'en-AU')
    const available = Object.values(roster).filter(player => player.enabled || personal.opponents.has(player.id))
    const selected = requestedOpponent ?? opponent.value
    requestedOpponent = undefined
    opponent.replaceChildren(new Option('All opponents', ''), ...available.map(player =>
      new Option(player.enabled ? player.name : player.name + ' (historical)', player.id)))
    opponent.value = available.some(player => player.id === selected) ? selected : ''
    const opponentsRows = available.filter(player => !opponent.value || opponent.value === player.id)
      .map(player => ({ player, metric: personal.opponents.get(player.id) ?? noRecord }))
    opponentsRows.sort((a, b) => {
      if (sort.value === 'name') return nameOrder(a, b)
      const get = row => sort.value === 'recent' ? row.metric.recent?.at :
        sort.value === 'netChips' && !row.metric.netSamples ? null : row.metric[sort.value]
      return (get(b) ?? -Infinity) - (get(a) ?? -Infinity) || nameOrder(a, b)
    })
    find('statistics-matches').replaceChildren(...opponentsRows.map(({ player, metric: row }) => {
      const card = element('article', undefined, 'opponent-record')
      const title = element('div', undefined, 'record-title')
      const icon = element('span', undefined, 'avatar')
      icon.setAttribute('aria-hidden', 'true')
      paintAvatar(icon, player)
      title.append(icon, element('h3', player.name))
      card.append(title, element('p', recordLabel(row)))
      card.append(facts([
        ['Played', fmt(row.completed)], ['Win rate', percent(row.winRate)],
        ['Current streak', streak(row, streakLabel(row.current))],
        ['Longest wins / losses', row.undated ? 'Unavailable' : `${row.longestWin} / ${row.longestLoss}`],
        ['Abandoned', fmt(row.abandoned)], ['Completed hands', hands(row)], ['Net chips', netChipLabel(row)], ['Recent', recent(row)]
      ]))
      return card
    }))

    const history = personal.history.filter(row => (!opponent.value || row.opponentId === opponent.value) &&
      (filter.value === 'all' || (filter.value === 'abandoned') === (row.outcome === 'Abandoned')))
    const pages = Math.max(1, Math.ceil(history.length / size))
    page = Math.min(page, pages - 1)
    find('history-items').replaceChildren(...history.slice(page * size, (page + 1) * size).map(row => {
      const entry = element('li', undefined, 'history-entry')
      entry.append(
        element('strong', `${row.outcome} · ${nameOf(row.humanId)} vs ${nameOf(row.opponentId)}`),
        element('span', row.variant ? variantFor(row.variant).short : 'Variant unavailable'),
        element('span', when(row.at)),
        element('span', `${fmt(row.hands)} hands · ${row.blinds == null ? 'Final blind unavailable' : 'Level ' + row.blinds} · ${row.duration == null ? 'Duration unavailable' : fmt(row.duration / 60000) + ' min'}`)
      )
      if (row.outcome !== 'Abandoned') entry.append(element('span', `Net chips ${row.netChips == null ? 'unavailable' : signed.format(row.netChips)}`))
      return entry
    }))
    find('history-page').textContent = history.length ? `Page ${page + 1} of ${pages} · ${fmt(history.length)} entries` : 'No matches in this view'
    previous.disabled = page === 0
    next.disabled = page >= pages - 1
  }
  for (const field of [identity, opponent, variant, sort, filter]) field.addEventListener('change', () => { page = 0; render() })
  previous.addEventListener('click', () => { if (page > 0) page -= 1; render() })
  next.addEventListener('click', () => { page += 1; render() })
  find('statistics-close').addEventListener('click', () => dialog.close())
  for (const button of dialog.querySelectorAll('[data-records-jump]')) {
    button.addEventListener('click', () => {
      const heading = find(button.dataset.recordsJump)
      heading.focus({ preventScroll: true })
      heading.scrollIntoView()
    })
  }
  return {
    show(human, versus = '') {
      identity.value = human ?? ''
      requestedOpponent = versus
      page = 0
      if (!dialog.open) dialog.showModal()
      render()
    },
    update(value, failed = false) {
      data = value
      unavailable = failed
      if (dialog.open) render()
    }
  }
}

export function createRecordFeed({ read, scope, publish }) {
  let generation = 0
  let model = null
  const channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel(`jpl-arcade-receipts-${scope}`) : null
  async function refresh({ notify = false } = {}) {
    if (notify) channel?.postMessage('receipts-committed')
    const expected = ++generation
    try {
      const value = deriveStatistics(await read())
      if (expected === generation) {
        model = value
        publish(model, false)
      }
      return value
    } catch {
      if (expected !== generation) return
      model = null
      publish(null, true)
    }
  }
  channel?.addEventListener('message', event => { if (event.data === 'receipts-committed') void refresh() })
  return { refresh, get model() { return model }, close() { channel?.close() } }
}
