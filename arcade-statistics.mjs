import { defaultVariant, variants } from './variants.mjs'

export const rankingMinimum = 5
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i
const safeInteger = (value, min, max) => Number.isSafeInteger(value) && value >= min && value <= max
const timestamp = value => safeInteger(value, 0, 8.64e15)
const optional = (value, test) => value == null || test(value)
const stacks = values => Array.isArray(values) && values.length === 2 &&
  values.every(value => safeInteger(value, 0, 80000)) && values[0] + values[1] === 80000
const chronological = (a, b) => (a.at ?? Infinity) - (b.at ?? Infinity) || a.id.localeCompare(b.id)
const byRecent = (a, b) => (b.at ?? -1) - (a.at ?? -1) || b.id.localeCompare(a.id)

function receipt(raw, abandoned) {
  if (!raw || ![1, 2].includes(raw.version) || typeof raw.matchId !== 'string' || !raw.matchId.trim() ||
      raw.matchId.length > 200 || !(raw.humanId === null || (typeof raw.humanId === 'string' && uuid.test(raw.humanId))) ||
      typeof raw.opponentId !== 'string' || !uuid.test(raw.opponentId)) return null
  // Format 1 predates Omaha. Format 2 always identifies the variant and its rules.
  const variant = raw.variant ?? (raw.version === 1 && (raw.rulesVersion == null || raw.rulesVersion === 1)
    ? defaultVariant : null)
  if ((variant !== null && (!Object.hasOwn(variants, variant) || variants[variant].rulesVersion !== raw.version ||
      (raw.rulesVersion != null && raw.rulesVersion !== variants[variant].rulesVersion))) ||
      (raw.version === 2 && (variant !== 'omaha' || raw.rulesVersion !== 2))) return null
  const at = abandoned ? raw.abandonedAt : raw.completedAt
  const hands = raw.completedHands
  const blinds = abandoned ? null : raw.finalBlindLevel
  if (!optional(at, timestamp) || !optional(raw.startedAt, timestamp) ||
      (at != null && raw.startedAt != null && raw.startedAt > at) ||
      !optional(hands, value => safeInteger(value, abandoned ? 0 : 1, Number.MAX_SAFE_INTEGER)) ||
      !optional(blinds, value => safeInteger(value, 1, 15))) return null
  if (abandoned ? raw.winner != null : ![0, 1].includes(raw.winner)) return null
  if (!abandoned && (!optional(raw.startingStacks, stacks) ||
      !optional(raw.finalStacks, value => stacks(value) && value[raw.winner] === 80000))) return null
  const start = raw.startingStacks?.[0] ?? ([1, 2].includes(raw.rulesVersion) ? 40000 : null)
  return {
    id: raw.matchId, humanId: raw.humanId, opponentId: raw.opponentId, variant,
    outcome: abandoned ? 'Abandoned' : raw.winner === 0 ? 'Win' : 'Loss',
    at: at ?? null, hands: hands ?? null, blinds: blinds ?? null,
    duration: at != null && raw.startedAt != null ? at - raw.startedAt : null,
    netChips: !abandoned && raw.finalStacks != null && start !== null ? raw.finalStacks[0] - start : null
  }
}

const empty = () => ({
  completed: 0, wins: 0, losses: 0, abandoned: 0, hands: 0,
  handSamples: 0, netChips: 0, netSamples: 0, current: null, longestWin: 0, longestLoss: 0, recent: null, undated: 0
})

function count(metric, row) {
  if (row.outcome === 'Abandoned') {
    metric.abandoned += 1
    return
  }
  const won = row.outcome === 'Win'
  metric.completed += 1
  metric.wins += Number(won)
  metric.losses += Number(!won)
  if (row.hands !== null) {
    metric.hands += row.hands
    metric.handSamples += 1
  }
  if (row.netChips !== null) {
    metric.netChips += row.netChips
    metric.netSamples += 1
  }
  if (row.at === null) metric.undated += 1
  else metric.recent = row
  const length = metric.current?.outcome === row.outcome ? metric.current.length + 1 : 1
  metric.current = { outcome: row.outcome, length }
  if (won) metric.longestWin = Math.max(metric.longestWin, length)
  else metric.longestLoss = Math.max(metric.longestLoss, length)
}

function finish(metric) {
  const { completed, handSamples, undated } = metric
  return {
    ...metric, winRate: completed ? metric.wins / completed : null,
    averageHands: handSamples ? metric.hands / handSamples : null,
    current: undated ? null : metric.current,
    longestWin: undated ? null : metric.longestWin,
    longestLoss: undated ? null : metric.longestLoss,
    recent: undated ? null : metric.recent
  }
}

function rank(values, compare) {
  let tied = []
  for (const row of values) {
    const comparison = tied.length ? compare(row, tied[0]) : 1
    if (comparison > 0) tied = [row]
    else if (comparison === 0) tied.push(row)
  }
  return tied
}

// The store supplies keys as well as values so misplaced receipts can be
// reported without treating the payload's claimed ID as authoritative.
export function deriveStatistics({ completed = [], abandoned = [] } = {}, variant) {
  const unique = new Map()
  const conflicts = new Set()
  let invalid = 0
  let duplicates = 0
  for (const [rows, retired] of [[completed, false], [abandoned, true]]) {
    for (const { key, value } of rows) {
      const row = receipt(value, retired)
      if (!row || row.id !== key) {
        invalid += 1
        continue
      }
      const prior = unique.get(key)
      if (!prior) unique.set(key, row)
      else if (JSON.stringify(prior) !== JSON.stringify(row)) conflicts.add(key)
      else duplicates += 1
    }
  }
  for (const key of conflicts) unique.delete(key)
  const groups = new Map()
  for (const row of [...unique.values()].filter(row => !variant || row.variant === variant).sort(chronological)) {
    if (!groups.has(row.humanId)) groups.set(row.humanId, {
      overall: empty(), opponents: new Map(), history: [], outcomes: []
    })
    const group = groups.get(row.humanId)
    if (!group.opponents.has(row.opponentId)) group.opponents.set(row.opponentId, empty())
    count(group.overall, row)
    count(group.opponents.get(row.opponentId), row)
    group.history.push(row)
    if (row.outcome !== 'Abandoned') group.outcomes.push(row)
  }
  for (const group of groups.values()) group.history.sort(byRecent)
  const blank = finish(empty())
  function forIdentity(id) {
    const group = groups.get(id || null)
    const overall = group ? finish(group.overall) : blank
    const opponents = new Map(group ? [...group.opponents].map(([key, metric]) => [key, finish(metric)]) : [])
    const rows = [...opponents].map(([id, metric]) => ({ id, ...metric }))
    const eligible = rows.filter(row => row.completed >= rankingMinimum)
    const compareRate = (a, b) => a.wins * b.completed - b.wins * a.completed
    return {
      overall, opponents, history: group?.history ?? [], outcomes: group?.outcomes ?? [],
      mostPlayed: rank(rows.filter(row => row.completed), (a, b) => a.completed - b.completed),
      highest: rank(eligible, compareRate), lowest: rank(eligible, (a, b) => compareRate(b, a))
    }
  }
  const filtered = new Map()
  return { forIdentity, invalid: invalid + conflicts.size, duplicates,
    forVariant(id) {
      if (!Object.hasOwn(variants, id) || id === variant) return this
      if (!filtered.has(id)) filtered.set(id, deriveStatistics({ completed, abandoned }, id))
      return filtered.get(id)
    } }
}

export function historyContext(personal, opponentId, { rematch = false, resultId = null } = {}) {
  const record = personal.opponents.get(opponentId)
  if (resultId) {
    // Compare outcomes preceding the specific committed receipt, not a future tab's result.
    const index = personal.outcomes.findIndex(row => row.id === resultId && row.opponentId === opponentId)
    const result = personal.outcomes[index]
    if (!result || result.at === null || personal.overall.undated || result.outcome !== 'Win') return []
    const earlier = personal.outcomes.slice(0, index).filter(row => row.opponentId === opponentId)
    const previous = earlier.at(-1)?.outcome
    let run = 0
    for (let i = earlier.length - 1; i >= 0 && earlier[i].outcome === previous; i -= 1) run += 1
    if (previous === 'Loss' && run >= 2) return [{ type: 'history-break', priority: 12, streak: run }]
    if (previous === 'Win' && run >= 1) return [{ type: 'history-extend', priority: 12, streak: run + 1 }]
    return []
  }
  if (!record?.completed) return [{ type: 'history-first', priority: 11 }]
  let repeated = 0
  if (!personal.overall.undated && rematch) {
    for (let i = personal.outcomes.length - 1; i >= 0 && personal.outcomes[i].opponentId === opponentId; i -= 1) repeated += 1
  }
  const summary = { wins: record.wins, losses: record.losses }
  if (repeated >= 2) return [{ type: 'history-repeat', priority: 11, count: repeated, ...summary }]
  if (record.current?.length >= 2) return [{
    type: record.current.outcome === 'Win' ? 'history-winning' : 'history-losing',
    priority: 11, streak: record.current.length, ...summary
  }]
  if (record.recent) return [{
    type: record.recent.outcome === 'Win' ? 'history-previous-win' : 'history-previous-loss', priority: 11, ...summary
  }]
  return [{ type: 'history-record', priority: 11, ...summary }]
}
