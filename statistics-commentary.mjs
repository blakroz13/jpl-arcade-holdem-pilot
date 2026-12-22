import { modes } from './commentary-voices.mjs'

const lines = {
  first: ['This is the first matchup in your local Arcade records.', 'First time facing this opponent here. Good luck.',
    'Fresh matchup on this browser. Let’s deal.', 'The local record is blank. Both seats have a clean sheet.'],
  'previous-win': ['You won the last recorded match against this opponent.', 'Last time went your way. Here’s a fresh deal.',
    'You took the last one. Your local record is {wins} wins and {losses} losses.',
    'Last time’s local win is on the books. It won’t post today’s blinds.'],
  'previous-loss': ['The opponent won the last recorded match.', 'A fresh chance after the last match went the other way.',
    'They took the last one. Your local record is {wins} wins and {losses} losses.',
    'The last result is in the book. The deck hasn’t read it.'],
  record: ['Your local record in this pairing is {wins} wins and {losses} losses.', 'Here we go again. Your local record is {wins} wins and {losses} losses.',
    'On this browser you’re {wins} wins and {losses} losses in this matchup.', '{wins} wins, {losses} losses. The local book can stay open.'],
  winning: ['You have {streak} consecutive local wins in this matchup.', 'You’ve won the last {streak} here. Good luck again.',
    '{streak} straight local wins against this seat. Fresh cards, though.', '{streak} straight wins here. Try telling the deck it owes you another.'],
  losing: ['You have {streak} consecutive local losses in this matchup.', 'The last {streak} went the other way. This one starts level.',
    '{streak} losses on the trot here. Time for a fresh deal.', '{streak} down in a row here. Fortunately the chips reset.'],
  repeat: ['You have completed {count} consecutive local matches in this pairing.', 'Back again after {count} straight matches of this pairing.',
    '{count} matches with the same pairing, and another deal on the way.', '{count} in a row with the same pairing. The felt recognises the booking.'],
  break: ['This win ends a run of {streak} local losses in this pairing.', 'Nicely done. That breaks the {streak}-match losing run.',
    'That’s a win after {streak} losses on the trot.', 'The {streak}-match losing run has just run out of road.'],
  extend: ['This result extends your local winning streak to {streak} matches in this pairing.', 'That makes {streak} consecutive wins here. Good game.',
    '{streak} wins on the trot in this local matchup.', '{streak} in a row. The local record’s getting a bit lopsided.']
}

export const statisticsTemplates = Object.freeze(Object.entries(lines).flatMap(([type, entries]) =>
  entries.map((text, index) => Object.freeze({
    id: `receipt-${type}-${index + 1}`, event: 'history-' + type, mode: modes[index],
    text, speaker: 'table', weight: 1, cooldown: 3, status: 'general', topic: 'local-record'
  }))))
