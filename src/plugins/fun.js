'use strict';

const JOKES = [
  'Teacher: Homework kahan hai? Student: Sir, Wi-Fi ke sath upload kiya tha, shayad cloud mein reh gaya.',
  'Dost: Itna khush kyun ho? Main: Phone 1% par tha aur charger mil gaya — asli kamyabi!',
  'Teacher: Late kyun aaye? Student: Sir, khwab mein school aa gaya tha, uth kar wapas ghar jana para.'
];
const FACTS = [
  'Octopus ke teen dil hote hain.',
  'Honey agar sahi tarah sealed ho to bohat lambi muddat tak kharab nahi hota.',
  'Banana botanical tor par berry hai, jab ke strawberry botanical berry nahi.'
];
const RIDDLES = [
  { q: 'Aisi kya cheez hai jo jitni zyada sukhti hai utni geeli hoti jati hai?', a: 'Towel' },
  { q: 'Aap ki hoti hai lekin doosre log aap se zyada istemal karte hain. Kya?', a: 'Aap ka naam' },
  { q: 'Bina zuban ke bolti hai aur bina kaan ke sunti hai. Kya?', a: 'Echo (goonj)' }
];
const COMPLIMENTS = [
  'Aap ki positive energy doosron ka din behtar bana sakti hai.',
  'Aap ki mehnat aur consistency qabil-e-tareef hai.',
  'Aap ki kindness aap ki khoobsurat quality hai.',
  'Aap mein seekhne aur behtar banne ki salahiyat hai.'
];
const EIGHT_BALL = [
  'Haan, chances achay lag rahe hain.',
  'Abhi yaqeen se nahi kaha ja sakta.',
  'Thora sabr karein aur dobara poochhein.',
  'Mumkin hai, lekin planning zaroor karein.',
  'Is waqt jawab mushkil se haan hai.'
];

function pick(items, random) {
  const value = typeof random === 'function' ? random() : Math.random();
  const index = Math.min(items.length - 1, Math.max(0, Math.floor(value * items.length)));
  return items[index];
}

function getRiddleIndex(raw) {
  if (raw === undefined || raw === null || raw === '') return 0;
  if (!/^[1-9]$/.test(String(raw))) return -1;
  const index = Number(raw) - 1;
  return index < RIDDLES.length ? index : -1;
}

module.exports = [
  { name: 'joke', aliases: ['jokes'], description: 'Get a clean joke', async execute(context) {
    return '😂 ' + pick(JOKES, context.random);
  } },
  { name: 'fact', aliases: ['facts'], description: 'Get a general knowledge fact', async execute(context) {
    return '🧠 Fact: ' + pick(FACTS, context.random);
  } },
  { name: 'riddle', aliases: ['paheli'], description: 'Get a numbered riddle and reveal its matching answer', async execute(context) {
    const args = context.args || [];
    const isAnswer = String(args[0] || '').toLowerCase() === 'answer';
    const rawIndex = isAnswer ? args[1] : args[0];
    const index = getRiddleIndex(rawIndex);
    if (index < 0) return 'Usage: .riddle [1-' + RIDDLES.length + '] or .riddle answer [1-' + RIDDLES.length + ']';
    const item = RIDDLES[index];
    if (isAnswer) return 'Answer ' + (index + 1) + ': ' + item.a;
    return '🧩 Paheli ' + (index + 1) + ': ' + item.q
      + '\\nJawab ke liye .riddle answer ' + (index + 1) + ' likhein.';
  } },
  { name: '8ball', aliases: ['eightball'], description: 'Ask the magic 8-ball a yes/no question', async execute(context) {
    if (!(context.args || []).join(' ').trim()) return 'Usage: .8ball <yes/no question>';
    return '🎱 ' + pick(EIGHT_BALL, context.random);
  } },
  { name: 'compliment', aliases: ['praise'], description: 'Get a positive message', async execute(context) {
    return '✨ ' + pick(COMPLIMENTS, context.random);
  } }
];
