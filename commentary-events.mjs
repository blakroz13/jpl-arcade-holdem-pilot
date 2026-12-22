import { standardDeck } from './deck.mjs'
import { evaluateShowdown, inspectHand, inspectOmaha } from './evaluator.mjs'

const ranks = 'A23456789TJQKA'
const actions = new Set(['check', 'call', 'bet', 'raise', 'all-in', 'fold'])
const priority = {
  'match-win': 12, 'match-loss': 12, rematch: 11, intro: 11, 'bad-beat': 10,
  'ten-five': 9, 'six-nine': 9, 'draw-made': 9, 'draw-missed': 9, 'ace-high': 9, 'top-pair': 9,
  strong: 8, weak: 8, split: 8, 'human-win': 8, 'opponent-win': 8,
  'human-fold': 8, 'opponent-fold': 8, showdown: 7, blinds: 7, 'all-in': 6, 'large-raise': 6, advantage: 5
}

function madeDraw(cards, board) {
  const flop = board.slice(0, 3)
  const five = [...cards, ...flop]
  const flopRank = inspectHand(five).rank
  const fourFlush = [...'cdhs'].some(suit => five.filter(card => card[1] === suit).length === 4 &&
    cards.some(card => card[1] === suit))
  const fourStraight = Array.from({ length: 10 }, (_, index) => [...ranks.slice(index, index + 5)])
    .some(run => run.filter(rank => five.some(card => card[0] === rank)).length === 4)
  const riverRank = inspectHand([...cards, ...board]).rank
  if (!fourFlush && !fourStraight || flopRank >= 5) return null
  if (riverRank === 9 || (fourFlush && riverRank === 6) || (fourStraight && riverRank === 5)) return 'draw-made'
  return riverRank < 5 ? 'draw-missed' : null
}

// Exact heads-up river enumeration, used only when both hands were already
// tabled before the river and the turn leader lost the completed showdown.
export function isRiverBadBeat(tabled, board, winner, exposedBeforeRiver) {
  if (!exposedBeforeRiver || tabled.length !== 2 || board.length !== 5 || ![0, 1].includes(winner)) return false
  const cards = [0, 1].map(seat => tabled.find(hand => hand.seat === seat)?.cards)
  if (cards.some(hand => hand?.length !== 2)) return false
  const turn = board.slice(0, 4)
  const leader = 1 - winner
  const known = new Set([...cards.flat(), ...turn])
  const possibilities = standardDeck.filter(card => !known.has(card))
  let wins = 0
  for (const river of possibilities) {
    const leaders = evaluateShowdown(cards, [...turn, river])
    if (leaders.length === 1 && leaders[0] === leader) wins += 1
  }
  return wins / possibilities.length >= .9
}

export function createPublicCommentaryFeed(saved = {}) {
  const count = value => Number.isSafeInteger(value) && value >= 0 ? value : 0
  let hand = count(saved.hand), offset = count(saved.offset), level = count(saved.level), settled = saved.settled === true
  let advantage = saved.advantage ?? null, streak = count(saved.streak), lastWinner = saved.lastWinner ?? null
  return {
    snapshot: () => ({ hand, offset, level, settled, advantage, streak, lastWinner }),
    read(view) {
      if (!view?.blinds) return []
      const number = view.completedHands + (view.result ? 0 : 1)
      const list = []
      const emit = (type, extras = {}) => list.push(Object.freeze({
        type, priority: priority[type] ?? 1, ...extras
      }))
      if (number !== hand) {
        hand = number
        offset = 0
        settled = false
        emit('hand')
      }
      if (level && view.blinds.level > level) emit('blinds', { level: view.blinds.level })
      level = view.blinds.level
      let pot = 0
      let paid = [0, 0]
      for (const [index, event] of view.events.entries()) {
        if (event.type === 'board') paid = [0, 0]
        if (index >= offset && actions.has(event.type)) {
          const actor = event.seat
          const type = event.type === 'fold' ? (actor === 0 ? 'human-fold' : 'opponent-fold') :
            event.type === 'raise' && event.to - Math.max(...paid) >= pot ? 'large-raise' : event.type
          emit(type, { actor })
        }
        if (event.type === 'blind' || actions.has(event.type)) {
          pot += event.to - paid[event.seat]
          paid[event.seat] = event.to
        }
      }
      offset = view.events.length
      if (!view.result || settled) return list
      settled = true
      const winner = view.result.winners.length === 1 ? view.result.winners[0] : null
      streak = winner === null ? 0 : winner === lastWinner ? streak + 1 : 1
      lastWinner = winner
      if (streak >= 2) emit(winner === 0 ? 'human-streak' : 'opponent-streak', {
        streak, priority: streak >= 3 ? 8 : 6
      })
      if (view.result.reason === 'showdown' && view.tabled.length === 2 && view.board.length === 5) {
        emit('showdown')
        if (view.result.winners.length === 2) emit('split')
        else {
          const winner = view.result.winners[0]
          const cards = view.tabled.find(item => item.seat === winner).cards
          const winning = view.variant === 'omaha' ? inspectOmaha(cards, view.board) : inspectHand([...cards, ...view.board])
          emit(winner === 0 ? 'human-win' : 'opponent-win')
          if (winning.rank >= 5) emit('strong', { hand: winning.description })
          if (winning.rank === 1) emit('weak', { hand: winning.description })
          const reveal = view.events.findIndex(event => event.type === 'table')
          const river = view.events.findIndex(event => event.type === 'board' && event.street === 'river')
          if (view.variant !== 'omaha' &&
              isRiverBadBeat(view.tabled, view.board, winner, reveal >= 0 && reveal < river)) emit('bad-beat')
        }
      }
      if (view.variant !== 'omaha' && view.result.reason === 'showdown' && view.tabled.length === 2 && view.board.length === 5) {
        const opponent = view.tabled.find(item => item.seat === 1).cards
        const holding = opponent.map(card => card[0]).sort().join('')
        if (holding === '5T') emit('ten-five')
        if (holding === '69') emit('six-nine')
        const handRank = inspectHand([...opponent, ...view.board]).rank
        if (handRank === 1 && opponent.some(card => card[0] === 'A')) emit('ace-high')
        const top = Math.max(...view.board.map(card => ranks.lastIndexOf(card[0])))
        if (handRank === 2 && opponent.some(card => ranks.lastIndexOf(card[0]) === top)) emit('top-pair')
        const draw = madeDraw(opponent, view.board)
        if (draw) emit(draw)
      }
      if (view.phase === 'complete') emit(view.winner === 0 ? 'match-win' : 'match-loss')
      else {
        const leader = view.stacks.findIndex(stack => stack >= 60000)
        if (leader !== -1 && leader !== advantage) emit('advantage')
        advantage = leader
      }
      return list
    }
  }
}
