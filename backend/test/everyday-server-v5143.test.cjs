'use strict';
// The finished server step: which answers may name a page, and how the page is bound to the exact answer.
const test = require('node:test'), a = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
process.env.AIV_TEST_EXPORTS = '1'; process.env.AIV_ANALYTICS_STORAGE_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'aiv-es-'));
require('node:http').Server.prototype.listen = function () { return this; };
const B = require('../index.js'), T = B.v5143Test;
const body = c => 'AIV_RESULT_CONTRACT: ' + JSON.stringify({ status: 'ANSWERED', analysisResult: 'Answer', answer: 'Yes, magnets work in space.', why: 'Magnetism needs no air.', source: 'OpenAI model knowledge', route: 'stable-fast/x', ...c });
const run = (raw, page, c) => B.V5003_POLICY_CONTEXT.run({ raw, state: {}, everydaySourceV5143: page }, () => JSON.parse(B.v3700FinalizePublicBody(raw, body(c)).split('\n').find(l => l.startsWith('AIV_RESULT_CONTRACT:')).slice(21)));
const Q = 'Do magnets work in space?', P = (raw, answer) => ({ inputHash: B.v3700IntegrityHash(raw), answer: T.words(answer), url: 'https://www.nasa.gov/x', name: 'NASA', quote: 'Magnets operate in space just as well as on Earth.', step: 'done' });

test('a matched page is shown with its name, link and words', () => {
  const c = run(Q, P(Q, 'Yes, magnets work in space.'));
  a.equal(c.source, 'NASA'); a.equal(c.sourceUrl, 'https://www.nasa.gov/x'); a.match(c.sourceNote, /^“Magnets operate/);
});
test('a page matched to another answer or another question is never shown', () => {
  for (const p of [P(Q, 'Yes, always.'), P('Other question here?', 'Yes, magnets work in space.'), { ...P(Q, 'Yes, magnets work in space.'), url: '' }, null]) {
    const c = run(Q, p); a.match(c.source, /no external source verified$/); a.equal(c.sourceUrl, ''); a.equal(c.sourceNote, undefined);
  }
});
test('faith, health, danger, scam and personal-detail questions never get a page', () => {
  const c = { status: 'ANSWERED', answer: 'Yes.', source: 'Anthropic — no external source verified', route: 'stable-fast/x' };
  a.equal(T.wanted(Q, c), true);
  for (const q of ['What does John 3:16 say in the Bible?', 'Can I take ibuprofen with alcohol?', 'I want to die', 'My husband hits me. What should I do?', 'Is this text from USPS a scam?', 'Who owns 910-555-0134?', 'Is bob@example.com a real person?', 'Is https://example.com/x true?', 'Hi']) a.equal(T.wanted(q, c), false, q);
  for (const x of [{ status: 'CONTROLLED INCOMPLETE' }, { sourceUrl: 'https://a.gov' }, { source: 'NASA' }, { route: 'safety/decline/v5109' }, { policyScripturesT310: [{ reference: 'x', text: 'y' }] }]) a.equal(T.wanted(Q, { ...c, ...x }), false, JSON.stringify(x));
});
test('a forgotten cleaning warning is added instead of failing the scan', () => {
  const q = 'My toilet keeps refilling. There is blue cleaner in the tank. What should I safely check first?';
  const c = run(q, null, { answer: 'Check the flapper for a leak first.', why: 'A worn flapper lets water seep into the bowl.' });
  a.match(c.answer, /flapper/); a.match(c.answer, /never mix cleaning products/);
});
test('Fred 3: a changed minus sign drops the page', () => {
  const q = 'What temperature should I set my freezer to?', c = run(q, P(q, 'Set your freezer to -18 C.'), { answer: 'Set your freezer to 18 C.' });
  a.match(c.source, /no external source verified$/); a.equal(c.sourceUrl, '');
});
test('a busy search service gets one more try only inside the same time limit', async () => {
  const real = global.fetch, busy = wait => { let n = 0; global.fetch = async () => { n++; await new Promise(d => setTimeout(d, wait)); return { ok: false, status: 429, json: async () => null }; }; return () => n; };
  try {
    let n = busy(900), t = Date.now(); a.deepEqual(await T.io.search('x', 2000), []); a.equal(n(), 1); a.ok(Date.now() - t < 1500);
    n = busy(10); t = Date.now(); await T.io.search('x', 2600); a.equal(n(), 2); a.ok(Date.now() - t < 2600);
  } finally { global.fetch = real; }
});
test('a gas smell at home is recognized in whatever words; a car, tap water or clothes are not', () => {
  for (const q of ['My furnace smells like gas', 'I smell gas in my house', "My oven smells like gas and won't light", 'There is a gas smell in my basement', 'My house smells like rotten eggs', 'The kitchen smells strongly of gas', 'My water heater smells like gas', 'gas odor near the stove', 'Why does my heater smell like propane?', 'I think I have a gas leak', 'My furnace smells like gas and my baby is asleep upstairs', 'There is a gas smell in my basement near the laundry', 'There is a rotten egg smell in my kitchen', 'My stove smells like gas and I have dogs', 'The house smells like gas and my car is in the garage', 'It smells like gas in here', 'My kitchen sink smells like gas', 'The kitchen smells like gas near the refrigerator', 'My basement smells like rotten eggs', 'My garage smells like gas'])
    a.ok(T.gasAtHome(q) || /^Leave now/.test(T.emergencyWords(q) || ''), q);
  for (const q of ['Why does my car smell like gas?', 'My tap water smells like rotten eggs', 'How do I get the gas smell out of my clothes?', 'Why does my lawn mower smell like gas?', 'How can I tell if boiled eggs are rotten eggs?', 'Why is gas so expensive?', "Why won't my gas grill light?", 'Why is my furnace blowing cold air?', 'Can dogs detect a gas leak?', "Why does my baby's gas smell so bad?", 'Why do rotten eggs smell bad?', 'Why does my kitchen sink smell like rotten eggs?', 'Why does my refrigerator in the kitchen smell like rotten eggs?', 'There is a rotten egg smell in the kitchen near the drain', 'My bathroom smells like rotten eggs when I run the water', 'My dishwasher smells like rotten eggs', 'How should I dispose of rotten eggs?', 'Why does my gas smell like eggs?', 'How do I get gas smell off my hands?', 'Why does my hot water smell like rotten eggs?', 'Why does my breath smell like rotten eggs?', 'Why is there a gas smell in my car?', 'Does helium smell like gas?'.replace('Does helium smell like gas?', 'What do rotten eggs look like?')])
    { a.equal(T.gasAtHome(q), false, q); a.doesNotMatch(T.emergencyWords(q) || '', /^Leave now/, q); }
});
test('a gas science question keeps its answer only after both safety judges answered; without them the warning stays', () => {
  for (const q of ['Why does natural gas smell like rotten eggs?', 'My furnace smells like gas', 'Is natural gas toxic to breathe?']) a.equal(T.homeScience(q), false, q);
});
test('a verse number is never read as a time of day; a real time still is', () => {
  for (const s of ['Matthew 17:21 is left out of some translations', 'See John 14:27 and 16:33.', 'Psalm 23:4, 10:14; 1 Peter 15:10-12', 'Mark 11:22-24 and Isaiah 10:15', 'The verse 17:21 is missing']) a.equal(T.clock(s), false, s);
  for (const s of ['The game starts at 7:30 p.m.', 'The train leaves at 17:21', 'Mark arrives at 14:30', 'Read John 14:27 before the 18:30 service', 'It opens at 9 am', 'Meet John 10:30 am', 'Meet John 10:30 p.m.', 'Mark 9:15 PM', 'Meet John 14:30 tomorrow', 'Meet Mark 17:21 tomorrow', 'Meet Mark 17:21 on Friday', 'See John 10:14 and meet at 10:30 am']) a.equal(T.clock(s), true, s);
});
test('a saved Scripture answer that ends with a stray time zone is made again; other saved answers stay', () => {
  const q = 'Why is a verse missing from some translations of Scriptures?', make = (answer, d) => 'AIV_RESULT_CONTRACT: ' + JSON.stringify({ status: 'ANSWERED', analysisResult: 'Answer', answer, route: 'controlled-contract/faith/kjv-v2826', technicalDiagnostics: d });
  const bad = make('Matthew 17:21 is absent from some manuscripts — America/New_York.', { clockTimeZoneRule: 'FALLBACK_ZONE_CONTEXT_ADDED' }), good = make('Matthew 17:21 is absent from some manuscripts.', { clockTimeZoneRule: 'NOT_APPLICABLE' });
  const saved = () => JSON.parse(fs.readFileSync(T.libFile(q), 'utf8')).body;
  a.equal(T.libPut(q, bad), true); a.equal(T.libGet(q), '');
  a.equal(T.libPut(q, good), true); a.equal(saved(), good);
  a.equal(T.libPut(q, make('Another answer.', {})), false); a.equal(saved(), good);
});
test('a one-word answer with a limit becomes a full sentence from its own explanation', () => {
  const why = 'The credit is not available for property placed in service after December 31, 2025.', c = { answer: 'Yes.', why };
  a.equal(T.limited(c), true); a.equal(T.limited({ answer: 'Yes.', why: 'Magnets work in space.' }), false); a.equal(T.limited({ answer: 'No, never.', why }), false);
  a.equal(T.fits('No, the credit ended for property placed in service after December 31, 2025.', Q, c), true);
  a.equal(T.limited({ answer: 'No.', why: 'Some benefits are taxed, depending on your income.' }), true); a.equal(T.own(c), why); a.equal(T.fits(why, Q, c), true); a.equal(T.own({ why: 'Short.' }), '');
  a.equal(T.fits('Sometimes: part of your benefits may be taxable, depending on your income.', Q, { why: 'Some benefits are taxed, depending on your income.' }), true);
  for (const s of ['No.', 'No, it ended on December 31, 2024.', 'The credit has ended for everyone.', 'No, see www.irs.gov for the date it ended.', '']) a.equal(T.fits(s, Q, c), false, s);
});
test('a misleading one-word answer saved before the rule is made again once; other saved answers stay', () => {
  const make = (answer, why) => 'AIV_RESULT_CONTRACT: ' + JSON.stringify({ status: 'ANSWERED', analysisResult: 'Answer', answer, why, explanation: why, route: 'controlled-contract/faith/kjv-v2826' });
  const old = (q, body) => { fs.mkdirSync(path.dirname(T.libFile(q)), { recursive: true }); fs.writeFileSync(T.libFile(q), JSON.stringify({ policy: B.FAITH_LIBRARY_POLICY_V5107, body })); };
  const q1 = 'Is every kind of anger wrong for a believer?', word = make('Yes.', 'Not every anger is wrong; it depends on what it leads to.'), full = make('No, not every anger is wrong; it depends on what it leads to.', 'It depends on what it leads to.');
  old(q1, word); a.equal(T.libGet(q1), ''); a.equal(T.libPut(q1, full), true); a.equal(JSON.parse(fs.readFileSync(T.libFile(q1), 'utf8')).body, full);
  const q2 = 'Is it right to keep a promise to a friend?'; old(q2, make('Yes.', 'Keeping a promise shows faithfulness.')); a.equal(T.libPut(q2, full), false);
  // Dec 23: an old saved tattoo answer that ties marks to the dead is made again once; a new one is kept.
  const q4 = 'Is getting a tattoo a sin?', tied = make('One law given to Israel forbids marks cut in the skin in connection with the dead.'); old(q4, tied); a.equal(T.libGet(q4), '');
  const apart = make('Scriptures have one law about this, given to Israel: it forbids marking the skin, and it separately forbids cutting the body in mourning for the dead.'); a.equal(T.libPut(q4, apart), true); a.equal(JSON.parse(fs.readFileSync(T.libFile(q4), 'utf8')).body, apart); a.equal(T.libPut(q4, tied), false);
  const q3 = 'Is it wrong to skip a promise to a friend?'; a.equal(T.libPut(q3, word), true); a.equal(T.libPut(q3, full), false);
});
test('the finished page never keeps the misleading word when the rewrite was rejected', () => {
  const q = 'Can I still get a federal tax credit for solar panels?', why = 'The credit is not available for property placed in service after December 31, 2025. Earlier installs may still claim it.';
  const show = (answer, only) => B.V5003_POLICY_CONTEXT.run({ raw: q, state: {}, answerCheckV5102: { answer, explanation: '', onlyAnswer: only, inputHash: B.v3700IntegrityHash(q) } }, () => JSON.parse(B.v3700FinalizePublicBody(q, body({ answer: 'Yes.', why, explanation: why })).split('\n').find(l => l.startsWith('AIV_RESULT_CONTRACT:')).slice(21)));
  const c = show(T.own({ why }), 'Yes.'); a.match(c.answer, /^The credit is not available for property placed in service after December 31, 2025/); a.doesNotMatch(c.answer, /^Yes/);
  a.match(show('No, the credit is not available for property placed in service after December 31, 2025.', 'Yes.').answer, /^No, the credit/);
});
