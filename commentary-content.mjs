import { modes } from './commentary-voices.mjs'
import { varietyTemplates } from './commentary-variety.mjs'
import { statisticsTemplates } from './statistics-commentary.mjs'

export { modes }
export const commentaryVersion = 2

// Prompts are indexed by the four Arcade voices in display order.
const table = {
  intro: ['A fresh heads-up match begins.', 'Good luck. Let’s see what the cards bring.', 'Pull up a chair. Blinds are in.', 'Fresh stacks. Let’s see how long they stay that way.'],
  hand: ['A new hand is dealt.', 'Another hand, another chance.', 'Fresh cards. Back into it.', 'New hand. The deck owes you nothing.'],
  'human-fold': ['You fold and concede the pot.', 'Plenty more hands to play.', 'You let that one go. On to the next.', 'That pot went straight past your seat.'],
  'opponent-fold': ['The opponent folds. The pot is yours.', 'Nicely done. That pot is yours.', 'They’ve had enough of that one.', 'The opposition has left the pot unattended.'],
  check: ['{actor} checks.', '{actor} keeps it simple with a check.', '{actor} taps the table.', '{actor} checks. Somebody wake the pot.'],
  call: ['{actor} calls the wager.', '{actor} is staying in this one.', '{actor} comes along for the ride.', '{actor} calls. The suspense has a cover charge.'],
  bet: ['{actor} opens the betting.', '{actor} gives the pot a little company.', '{actor} puts chips in the middle.', '{actor} bets. The quiet part is over.'],
  raise: ['{actor} increases the wager.', '{actor} raises the stakes in this hand.', '{actor} gives it another nudge.', '{actor} raises. Standing still is suddenly expensive.'],
  'large-raise': ['The raise increment is at least the pot before the action.', 'That raise puts a real decision on the table.', 'That’s a fair lump of chips.', 'That wasn’t a nudge. That was a bloody shove at the pot.'],
  'all-in': ['{actor} commits the whole remaining stack.', '{actor} is all-in. Here we go.', '{actor} sends the lot in.', '{actor} has put the entire stack on the witness stand.'],
  showdown: ['Both hands have been tabled.', 'Cards up. Let’s see it.', 'Righto, cards on the felt.', 'Cards up. The excuses can wait.'],
  'human-win': ['You win the hand.', 'Well played. The pot is yours.', 'That pot’s coming your way.', 'You take the pot. Leave them the felt.'],
  'opponent-win': ['The opponent wins the hand.', 'The opponent takes this one.', 'That pot’s heading across the table.', 'That stack just acquired some of your chips.'],
  split: ['The pot is split between both seats.', 'A share for each of you.', 'Share the bragging rights.', 'Split pot. Someone get a calculator for the smugness.'],
  strong: ['The winning hand is {hand}.', '{hand} is quite a hand to turn over.', '{hand}. That’ll do nicely.', '{hand}. The rest of the table can put its application in next hand.'],
  weak: ['The winning hand is {hand}.', '{hand} was enough to win.', '{hand} got the job done.', '{hand}. The trophy cabinet can wait.'],
  'bad-beat': ['The river overturns a substantial turn lead.', 'That river was a rough one for the turn leader.', 'The river’s pulled a proper swifty.', 'The turn leader had it lined up. The river had other bloody ideas.'],
  blinds: ['Blinds increase to level {level}.', 'Level {level}. A little more pressure now.', 'Up to level {level}, folks.', 'Level {level}. Blinds take no prisoners.'],
  advantage: ['One stack now holds at least three quarters of the chips.', 'One stack has opened up a sizeable lead.', 'Bit of a mountain forming on one side.', 'Three quarters of the chips have picked a side.'],
  'match-win': ['You win the match.', 'That’s the match. Nicely played.', 'That’s the lot. Well played.', 'You cleared the table. Leave them the chair.'],
  'match-loss': ['The opponent wins the match.', 'Good game. There’s always a rematch.', 'That’s the match. Fancy another?', 'The chips are gone. The rematch button survived.'],
  rematch: ['A rematch begins with fresh stacks.', 'Back for another round?', 'Same table, fresh stacks.', 'Round two. The chips have forgiven you.']
}

export const generalTemplates = Object.freeze([...Object.entries(table).flatMap(([event, lines]) =>
  lines.map((text, index) => Object.freeze({
    id: `table-${event}-${index + 1}`, event, mode: modes[index], text,
    speaker: 'table', weight: 1, cooldown: 2, status: 'general',
    ...(/\bbloody\b/i.test(text) && { profanity: true, clean: text.replace('bloody ', '') })
  }))
), ...varietyTemplates, ...statisticsTemplates])
