'use strict';
// Reviewed input only. No model, search, stemming, inferred aliases or partial matches.
const data = require('./plain-facts.json');
const ROUTE = 'reference/plain-facts/v5151';
const HEALTH = 'This is general information, not advice about your own situation. If you are sick or worried, ask your doctor.';
const PET = 'Every pet is different. Allergies or a health condition can change this, so ask your vet if you are unsure.';
const PET_NO = 'Every pet is different, but this one is not worth the risk. If you have questions, ask your vet.';
const normalize = raw => typeof raw === 'string' ? raw.trim().toLowerCase().replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/\s+/g, ' ').replace(/[?.!]+$/, '').trim() : '';
const questions = new Map();
function add(q, value) {
  const key = normalize(q);
  if (questions.has(key)) throw Error('Duplicate plain fact question: ' + key);
  questions.set(key, Object.freeze(value));
}
function https(url) { try { const u = new URL(url); return u.protocol === 'https:' && !u.username && !u.password; } catch { return false; } }
for (const kind of ['contagious', 'lasts', 'whatis', 'dogs', 'cats', 'guide', 'forms']) for (const row of data[kind]) {
  const url = row[kind === 'contagious' ? 4 : kind === 'dogs' || kind === 'cats' ? 3 : 2];
  if (!https(url)) throw Error('Invalid reviewed source URL');
}
// Whole questions, word for word, with one reviewed answer each.
for (const row of data.guide) for (const q of row[0]) add(q, { kind: 'guide', name: q, answer: row[1], url: row[2], source: row[3], disclaimer: '' });
// The Forms page puts these words in front of what the visitor typed (index.html, homeQuestion). Only that page gets these answers.
const FORMS_PREFIX = 'Find the official form and its official download page for: ';
for (const row of data.forms) for (const q of row[0]) add(FORMS_PREFIX + q, { kind: 'form', name: q, answer: row[1], url: row[2], source: row[3], button: row[4], disclaimer: '' });
for (const kind of ['contagious', 'lasts', 'whatis']) for (const row of data[kind]) for (const name of row[0]) {
  const value = { kind, name, answer: row[kind === 'contagious' ? 3 : 1], url: row[kind === 'contagious' ? 4 : 2], source: row[kind === 'contagious' ? 5 : 3], disclaimer: HEALTH };
  if (kind === 'contagious') {
    for (const verb of ['is', 'are']) for (const adjective of ['contagious', 'infectious', 'catching']) add(`${verb} ${name} ${adjective}`, value);
    for (const verb of ['catch', 'get']) for (const person of ['someone', 'someone else', 'another person']) add(`can you ${verb} ${name} from ${person}`, value);
    add(`is ${name} spread from person to person`, value);
  } else if (kind === 'lasts') {
    for (const verb of ['does', 'do']) add(`how long ${verb} ${name} last`, value);
  } else {
    // "What are pots?", "What does Ms. mean?" and the like are ordinary questions, not health ones.
    const twoMeanings = ['pots', 'mono', 'ms', 'ra', 'als', 'asd'].includes(name);
    for (const lead of twoMeanings ? ['what is', "what's", 'whats'] : ['what is', "what's", 'what are', 'whats', 'what does']) add(`${lead} ${name}${lead === 'what does' ? ' mean' : ''}`, value);
    // The answer itself must expand this particular alias, not a different name in its row.
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (new RegExp('\\b' + escaped + '(?: stands for|, short for)\\b', 'i').test(value.answer) ||
        (name === 'mrsa' && /The letters stand for /i.test(value.answer)) ||
        new RegExp('\\(' + escaped + '\\)', 'i').test(value.answer)) add(`what does ${name} stand for`, value);
  }
}
// Count nouns use their listed plural spelling; other aliases (raisins, chives, turkey) retain their own identity.
function foodWords(name, row) {
  return row[0].find(x => x === name + 's' || x === name.replace(/y$/, 'ies') || x === name + 'es') || name;
}
for (const kind of ['dogs', 'cats']) for (const row of data[kind]) for (const name of row[0]) {
  const singular = kind === 'dogs' ? 'dog' : 'cat', yes = row[1] === 'yes';
  const mild = row[0].includes('milk') || row[0].includes('avocado');
  const food = foodWords(name, row);
  const urgent = `If a ${singular} already ate some, call a vet or ASPCA Animal Poison Control now (see Help Contacts below).`;
  function value(predicate, subject) {
    const negative = ['bad', 'toxic', 'poisonous'].includes(predicate);
    // Avoidance, obstruction and poisoning are different propositions. The list does not establish toxicity for every "no".
    if (['toxic', 'poisonous'].includes(predicate) && !yes && !/poisonous|kidney failure|red blood cells|blood sugar|cyanide/.test(row[2])) return null;
    if ((mild || name === 'sugar-free gum' || name === 'sugar free gum') && ['toxic', 'poisonous'].includes(predicate)) return null;
    const pet = subject === 'my ' + singular ? 'your ' + singular : subject;
    let answer;
    if (mild) answer = (negative ? 'Yes. ' : '') + `It is best not to give ${pet} ${food}. ${row[2]}`;
    else if (yes) answer = (negative ? 'No, not a small amount. ' : 'Yes, ') + `${negative ? pet[0].toUpperCase() + pet.slice(1) : pet} can eat ${food} in small amounts. ${row[2]}`;
    else answer = (negative ? 'Yes. ' : 'No. ') + `Never give ${pet} ${food}. ${row[2]} ${urgent}`;
    return { kind, name, predicate, answer, url: row[3], source: row[4], disclaimer: yes ? PET : PET_NO };
  }
  for (const subject of [kind, 'a ' + singular, 'my ' + singular]) for (const modal of ['can', 'could']) for (const verb of ['eat', 'have']) add(`${modal} ${subject} ${verb} ${name}`, value('eat', subject));
  for (const verb of ['is', 'are']) for (const predicate of ['safe', 'ok', 'okay', 'good', 'bad', 'toxic', 'poisonous']) for (const prep of ['for', 'to']) for (const subject of [kind, 'my ' + singular]) {
    const v = value(predicate, subject);
    if (v) add(`${verb} ${name} ${predicate} ${prep} ${subject}`, v);
  }
}
// The whole list, asked for in general.
for (const [kind, pet, good, bad] of [
  ['dogs', 'dog', 'carrots, green beans, blueberries, apples without seeds, and plain cooked eggs', 'xylitol (a sweetener), grapes, raisins, chocolate, garlic, onions or macadamia nuts'],
  ['cats', 'cat', 'plain cooked chicken, turkey, beef and fish', 'lilies, onions, garlic, chives, chocolate, grapes or raisins']]) {
  const src = kind === 'dogs' ? data.dogs.find(r => r[0].includes('chocolate')) : data.cats.find(r => r[0].includes('chicken'));
  const bsrc = data[kind].find(r => r[0].includes('chocolate'));
  const all = `Never give ${kind} ${bad}. Good foods for ${kind}, in small amounts, include ${good}.`;
  const yes = { kind, name: 'list', answer: all, url: src[3], source: src[4], disclaimer: PET };
  const no = { ...yes, answer: `Never give ${kind} ${bad}. If a ${pet} already ate some, call a vet or ASPCA Animal Poison Control now (see Help Contacts below).`, url: bsrc[3], source: bsrc[4], disclaimer: PET_NO };
  for (const who of [kind, 'a ' + pet, 'my ' + pet]) for (const f of ['foods', 'food', 'human foods', 'human food', 'people food', 'people foods']) {
    for (const w of ['what', 'which']) { add(`${w} ${f} can ${who} eat`, yes); add(`${w} ${f} can ${who} not eat`, no); }
    for (const v of ['are', 'is']) { for (const x of ['good', 'safe', 'ok']) add(`what ${f} ${v} ${x} for ${who}`, yes); for (const x of ['bad', 'toxic', 'poisonous']) for (const t of ['for', 'to']) add(`what ${f} ${v} ${x} ${t} ${who}`, no); }
  }
  for (const who of [kind, 'my ' + pet]) { add(`what can ${who} eat`, yes); for (const q of [`what can ${who} not eat`, `what can't ${who} eat`, `what should ${who} not eat`]) add(q, no); }
}
// Harmful foods, roughly the most dangerous first. The sources do not publish a ranking, so the page says "roughly".
const DANGER = {
  dogs: ['xylitol', 'wild mushrooms', 'grapes', 'chocolate', 'raw bread dough', 'garlic', 'onions', 'macadamia nuts', 'cooked bones', 'cherries', 'avocado'],
  cats: ['lilies', 'onions', 'garlic', 'chocolate', 'raw bread dough', 'grapes', 'macadamia nuts', 'milk'] };
const danger = (kind, row) => { const i = DANGER[kind].findIndex(n => row[0].includes(n)); return i < 0 ? 99 : i; };
// Steps read on the Pet Poison Helpline and ASPCA pages, December 26, 2026.
const HELPLINE = 'https://www.petpoisonhelpline.com/pet-owners/emergency/', ASPCA_CALL = 'https://www.aspca.org/pet-care/animal-poison-control';
const steps = pet => ({ title: `If a ${pet} ate something harmful`, heading: 'What to do right away', rows: [
  ['1. Move your pet away', 'Take away any food that is left.', HELPLINE],
  ['2. Check your pet', 'Is it breathing and acting normally? If not, go to an emergency vet now.', HELPLINE],
  ['3. Call for help', 'Call your vet, ASPCA Animal Poison Control at 888-426-4435, or Pet Poison Helpline at 855-764-7661. Both lines are open day and night. There may be a fee.', ASPCA_CALL],
  ['4. Do not make your pet vomit', 'Give no home remedies either, unless a vet or the helpline tells you to.', HELPLINE]], note: 'Do not wait for your pet to look sick before you call.' });
const LABELS = { grapes: 'grapes and raisins', onions: 'onions, chives, leeks', xylitol: 'xylitol (in some sugar-free gum)', 'chicken bones': 'cooked bones', 'raw bread dough': 'raw dough', chicken: 'chicken, turkey', milk: 'milk, yogurt', salmon: 'salmon' };
const CAT_LABELS = { onions: 'onions', garlic: 'garlic, chives', salmon: 'fish, such as salmon' };
function chart(kind) {
  if (kind === 'contagious') return { kind, title: 'See which illnesses are contagious', heading: 'Contagious illnesses', rows: data.contagious.map(r => [r[1], r[2], r[4]]), note: HEALTH };
  if (kind === 'lasts') return { kind, title: 'See how long other illnesses last', heading: 'How long it usually lasts', rows: data.lasts.map(r => [r[4], r[5], r[2]]), note: HEALTH };
  if (kind !== 'dogs' && kind !== 'cats') return null;
  const pet = kind === 'dogs' ? 'dog' : 'cat';
  const pets = pet + 's', group = ok => data[kind].filter(r => (r[1] === 'yes') === ok).sort((a, b) => ok ? 0 : danger(kind, a) - danger(kind, b)).map(r => [(kind === 'cats' && CAT_LABELS[r[0][0]]) || LABELS[r[0][0]] || r[0][0], r[2], r[3]]);
  return { kind: 'petfoods', title: `Foods ${pets} can eat`, heading: 'OK in small amounts', rows: group(true), note: PET,
    avoid: { title: `Foods to keep away from ${pets}`, heading: 'Roughly the most dangerous first', rows: group(false), note: `Any of these can be a problem. If a ${pet} ate one, see what to do right away, just below.` }, steps: steps(pet) };
}
function find(raw) { return questions.get(normalize(raw)) || null; }
function answer(raw) { const found = find(raw); return found ? { ...found, chart: chart(found.kind) } : null; }
module.exports = { ROUTE, normalize, find, answer, chart };
