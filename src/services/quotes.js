'use strict';

// Original short quotes written for this bot. No attribution is claimed:
// these lines are not quoted from any author.
const QUOTES = Object.freeze([
  'Mehnat kabhi zaya nahi hoti — waqt lagta hai, par rang zaroor aata hai.',
  'Chhota qadam bhi qadam hota hai. Bas rukna mat.',
  'Jo aaj mushkil lag raha hai, wohi kal tumhari kahani banega.',
  'Sapne dekhna aasaan hai; unke peeche roz chalna hi asal kaam hai.',
  'Har subah ek naya mauqa hai — kal wali ghalti aaj dohraya mat.',
  'Sabr ka phal der se milta hai, par meetha zaroor hota hai.',
  'Khud par bharosa rakho — duniya usi ki sunti hai jo khud ko sunta hai.',
  'Kam bolna, zyada karna. Kaam khud bolta hai.',
  'Manzil door ho to kya hua — raasta chalne wale ka hota hai.',
  'Aaj ki thakan kal ki jeet ki keemat hai.',
  'Jo log tum par hanste hain, wohi ek din tumhari kamyabi par taali bajayenge.',
  'Seekhna kabhi band mat karo — har din kuch naya sikhaata hai.'
]);

function getQuote(index) {
  if (!Number.isInteger(index) || index < 1 || index > QUOTES.length) return null;
  return QUOTES[index - 1];
}

function randomQuote(randomFn = Math.random) {
  const pick = typeof randomFn === 'function' ? randomFn : Math.random;
  return QUOTES[Math.floor(pick() * QUOTES.length)];
}

module.exports = { QUOTES, getQuote, randomQuote };
