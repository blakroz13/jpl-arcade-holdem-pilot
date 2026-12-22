import { modes } from './commentary-voices.mjs'

const scenes = {
  intro: ['The stacks are even and the button has been assigned.', 'Two seats, two fresh stacks. Good game.', 'Righto, the table’s open.', 'Equal stacks. Equal opportunity to make a mess of it.'],
  hand: ['A fresh deal starts with the blinds in place.', 'A clean slate for this hand.', 'Blinds in. Eyes on the felt.', 'Yesterday’s excuses are invalid for this hand.'],
  'human-fold': ['Your remaining stack carries forward to the next hand.', 'Sometimes letting one go is the good decision.', 'Save those chips for another spot.', 'Fold accepted. The pot will survive the rejection.'],
  'opponent-fold': ['The opponent concedes before showdown.', 'That one is yours without turning a card over.', 'No need to show them what you had.', 'A pot with no interview afterwards. Lovely.'],
  check: ['{actor} passes the action without placing a wager.', '{actor} checks and keeps the options open.', '{actor} gives the felt a tap. No more chips yet.', 'A check from {actor}. The pot has requested an update.'],
  call: ['{actor} matches the outstanding price.', '{actor} pays to keep the hand going.', '{actor} is in for the asking price.', '{actor} bought another chapter. Hope the ending’s decent.'],
  bet: ['{actor} places the first wager of this street.', '{actor} puts a decision across the table.', '{actor} is first to put something on it.', '{actor} gives the street its first invoice.'],
  raise: ['{actor} sets a higher amount to call.', '{actor} gives the other seat a new decision.', '{actor} has put the price up.', '{actor} raises the rent without so much as a letter.'],
  'large-raise': ['The size of that raise puts more of the available stack at risk.', 'That one is worth a moment to consider.', 'That’s more than a gentle tap on the shoulder.', 'That raise has a postcode of its own.'],
  'all-in': ['The seat making that wager has no chips behind.', 'Everything is in from that seat now.', 'No change left behind for {actor}.', '{actor} has stopped budgeting for later.'],
  showdown: ['The tabled hands can now be compared.', 'Time to see how they stack up.', 'Nothing else to put in. Show us the cards.', 'Two tabled hands and nowhere to hide the commentary.'],
  'human-win': ['The contested chips have been awarded to your seat.', 'Enjoy that one. On to the next deal.', 'Slide that lot over here.', 'You won it. The other chair can write the enquiry.'],
  'opponent-win': ['The opponent takes the awarded pot.', 'One for the other seat. There’s still play left.', 'The other side of the felt gets paid.', 'Your opponent has adopted the pot.'],
  split: ['The tabled hands are equal in rank.', 'A tie. The chips find their way to both seats.', 'Half the pot and twice the chat.', 'Even the cards refused to pick a side.'],
  strong: ['The pot is awarded with {hand}.', 'That {hand} deserves a look.', '{hand} is a handy thing to turn up with.', '{hand}. The rest were just attending.'],
  weak: ['{hand} wins the comparison.', 'Sometimes {hand} is all you need.', 'That {hand} will spend just as well.', '{hand} wins. The trophy can be the small one.'],
  'bad-beat': ['The turn favourite loses on the final card.', 'A hard river for the seat that led on the turn.', 'There’s one that turned around right at the end.', 'The river waited until the last second to be difficult.'],
  blinds: ['The blind schedule advances to level {level}.', 'Level {level} puts a bit more in play each hand.', 'Bigger blinds at level {level}. Keep an eye on the stack.', 'Level {level}. Paying to sit still just got pricier.'],
  advantage: ['One seat has a clear majority of the chips.', 'There’s a sizeable lead, with play still to come.', 'One stack’s doing all the talking at the moment.', 'The smaller stack has noticed the property boom.'],
  'match-win': ['Your seat holds all the chips. The match is complete.', 'You saw that one through. Good game!', 'All the chips have come home.', 'You won the match. The opposition can keep the furniture.'],
  'match-loss': ['The opponent holds all the chips. The match is complete.', 'Well played. A new match starts evenly again.', 'That’s time. The rematch is right there.', 'No chips left to argue the point.'],
  rematch: ['Both stacks reset for the rematch.', 'A new match and a fresh start for both.', 'Same pair of seats. New deal.', 'Back for a second opinion from the deck.'],
  'human-streak': ['You have won {streak} consecutive hands.', '{streak} on the trot. Nicely done.', '{streak} straight pots your way.', '{streak} in a row. The other stack would like a word.'],
  'opponent-streak': ['The opponent has won {streak} consecutive hands.', 'That makes {streak} in a row for the other seat.', '{streak} on the trot across the felt.', 'The opponent’s had {streak} straight pots. The table is developing a lean.'],
  idle: ['Action remains with your seat.', 'Take your time. The table can wait.', 'No rush. Work out what the pot’s worth to you.', 'The felt has all day. The chips are less patient.']
}

const second = {
  idle: ['You can review the available actions before deciding.', 'Have another look at the stacks if it helps.', 'Plenty of time to count it up.', 'There’s a pause in the proceedings. Nobody tell the blinds.'],
  hand: ['The button moves with the new hand.', 'Fresh cards, fresh decisions.', 'New deal. See what turns up this time.', 'The next hand is here and knows nothing of your reputation.'],
  'large-raise': ['Compare the new call amount with the pot and remaining stacks.', 'Take a look at the price before you decide.', 'That’ll make the next call a proper decision.', 'That raise arrived with its own luggage.'],
  'human-win': ['The winner’s stack has been credited.', 'Good result. Stack those chips.', 'That one’s in the bank, so to speak.', 'The pot has changed addresses. Yours.']
}

export const varietyTemplates = Object.freeze(
  [scenes, second].flatMap((group, batch) => Object.entries(group).flatMap(([event, entries]) =>
    entries.map((text, index) => Object.freeze({
      id: `arcade-${event}-${batch + 2}-${index + 1}`, event, mode: modes[index], text,
      speaker: 'table', weight: 1, cooldown: 2, status: 'general'
    }))
  ))
)
