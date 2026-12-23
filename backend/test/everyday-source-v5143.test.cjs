'use strict';
const test = require('node:test'), a = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const S = require('../modules/everyday-source.cjs');
const PAGE = t => '<html><body><main>' + t.map(x => '<p>' + x + '</p>').join('') + '</main></body></html>';
const io = (pages, reply, hits) => ({ search: async (_q, _ms, only) => only ? [] : hits || Object.keys(pages).map(url => ({ url })), page: async u => pages[u] || '', ask: async () => reply });
const backs = (quote, page = 1) => ({ result: 'backs', same_main_point: true, page, quote });
const U = 'https://www.usda.gov/leftovers';
const Q = 'How many days can cooked chicken stay in the refrigerator?', A = 'Cooked chicken can stay in the refrigerator for three to four days.';
const GOOD = 'Cooked chicken keeps for 3 to 4 days in the refrigerator.';

test('a page is named only with a whole sentence that is really on it', async () => {
  const pages = { [U]: PAGE([GOOD, 'Do not eat raw chicken from the refrigerator unless it has been cooked first.']) };
  const ok = await S.find(Q, A, '', io(pages, backs(GOOD)), 9000);
  a.equal(ok.found.url, U); a.equal(ok.found.name, 'U.S. Department of Agriculture'); a.equal(ok.found.quote, GOOD);
  for (const bad of ['Cooked chicken keeps for 3 to 4 days in the freezer.', 'Cooked chicken keeps for 3 to 4 days', 'Do not eat raw chicken from the refrigerator'])
    a.equal((await S.find(Q, A, '', io(pages, backs(bad)), 9000)).found, null, bad);
});
test('a different number, a different main point, or no clear match names no page', async () => {
  const wrong = 'Cooked chicken keeps for 7 days in the refrigerator.';
  a.equal((await S.find(Q, A, '', io({ [U]: PAGE([wrong]) }, backs(wrong)), 9000)).found, null);
  const pages = { [U]: PAGE([GOOD]) };
  for (const r of [null, {}, { result: 'none' }, { ...backs(GOOD), same_main_point: false }, { ...backs(GOOD), same_main_point: 'true' }, { ...backs(GOOD), result: 'differs' }, backs(GOOD, 2), backs(GOOD, 'x')])
    a.equal((await S.find(Q, A, '', io(pages, r), 9000)).found, null, JSON.stringify(r));
});
test('failures and slow services never throw and never name a page', async () => {
  const boom = async () => { throw new Error('down'); };
  a.equal((await S.find(Q, A, '', { search: boom, page: boom, ask: boom }, 9000)).found, null);
  a.equal((await S.find(Q, A, '', { ...io({ [U]: PAGE([GOOD]) }, backs(GOOD)), ask: boom }, 9000)).found, null);
  a.equal((await S.find(Q, A, '', io({ [U]: PAGE([GOOD]) }, backs(GOOD)), 100)).found, null);
});
test('forums, shops, look-alikes, old copies and unknown sites are never used', () => {
  for (const u of ['https://www.reddit.com/r/x', 'https://community.irs.gov/x', 'https://www.lowes.com/product/x', 'https://19january2017snapshot.epa.gov/x', 'https://www.consumerfinance.gov/archive/blog/x', 'https://irs.gov.example.com/x', 'http://www.usda.gov/x', 'https://some-blog.net/x', 'nonsense'])
    a.equal(S.rank(u), 9, u);
  a.equal(S.rank('https://www.irs.gov/w9'), 1);
});
test("another country's official page needs that country in the question", () => {
  a.equal(S.abroadOk('https://www.gov.uk/x', 'Does a warranty cover accidental damage?'), false);
  a.equal(S.abroadOk('https://www.gov.uk/x', 'How do I renew a passport in the UK?'), true);
});
test('an official address in the answer is read first', () => {
  a.deepEqual(S.ownPages('Get it at www.irs.gov/w9. Or shop.example.com/x.'), [{ url: 'https://www.irs.gov/w9' }]);
  a.deepEqual(S.ownPages('irs.gov.example.com/w9'), []);
});
test('the reply reader takes the first whole object only', () => {
  a.deepEqual(S.readJson('ok {"a":"}"} then {"b":2}'), { a: '}' }); a.equal(S.readJson('{"a":'), null); a.equal(S.readJson('none'), null);
});
test("one city's page is not used for rules, fees or services, but may teach a general fact", () => {
  const u = 'https://www.covingtonwa.gov/permits';
  a.equal(S.localOk(u, 'Do I need a permit to build a deck?', 'Usually yes.'), false);
  a.equal(S.localOk(u, 'How do I fix a leaking flapper?', 'Replace it.'), true);
  a.equal(S.localOk('https://www.irs.gov/x', 'What is the tax form?', 'W-9'), true);
});
test('numbers: a second unit or a side temperature may be missing, the main amount may not', () => {
  const sun = 'About 93 million miles (about 150 million kilometers) on average.';
  a.equal(S.numbersAgree(sun, 'The Sun is about 93 million miles away.', 'How far is the sun?'), true);
  a.equal(S.numbersAgree(sun, 'The Sun is about 91 million miles away.', 'How far is the sun?'), false);
  a.equal(S.numbersAgree('3 to 4 days at 40°F (4°C) or below.', 'Eat within 3 to 4 days.', Q), true);
  a.equal(S.numbersAgree('Set it to 40°F or below.', 'Keep it cold.', 'What temperature should a refrigerator be?'), false);
});
test('pages can be read first and judged later against the final words', async () => {
  let asked = 0; const x = { ...io({ [U]: PAGE([GOOD]) }, null), ask: async () => { asked++; return backs(GOOD); } };
  const got = await S.find(Q, 'unfinished', '', x, 9000, true); a.equal(asked, 0); a.equal(got.found, null);
  a.equal((await S.judge(Q, A, '', got.pages, x, 3000)).found.url, U);
  a.equal((await S.judge(Q, 'Cooked chicken keeps for nine days.', '', got.pages, x, 3000)).found, null);
});
test('asking for a video does not spoil the search', () => {
  a.equal(S.searchWords("My sink drain is clogged. Where can I find a good how-to video?"), 'My sink drain is clogged.');
  a.equal(S.searchWords('Where can I find a video?'), 'Where can I find a video?');
  a.equal(S.searchWords('Are there ways to seal a drafty door?'), 'Are there ways to seal a drafty door?');
});
test('Fred 1: a sentence under a warning heading, or called false right after, is never used', async () => {
  const q = 'How do I clean my laptop screen?', w = 'Spray water directly onto your laptop screen.', u = 'https://support.apple.com/x', ask = async h => (await S.find(q, w, '', { search: async () => [{ url: u }], page: async () => h, ask: async () => backs(w) }, 9000)).found;
  const long = '<p>' + 'Keep the laptop clean and dry at all times. '.repeat(20) + '</p>';
  for (const h of ['<h2>Never:</h2><ul><li>' + w + '</li></ul>', '<h2>Never</h2><ul><li>Use paper towels on the screen.</li><li>' + w + '</li></ul>', '<p>Do not: ' + w + '</p>', '<h3>Common mistakes</h3><p>' + w + '</p>', '<p>' + w + '</p><p>False. It can ruin it.</p>', '<aside><h2>Avoid</h2></aside><p>' + w + '</p>',
    '<p>' + w + ' False. It can ruin it.</p>', '<h2>Never.</h2><p>' + w + '</p>', '<p>Never do this. ' + w + '</p>', '<p>Many people believe this will clean it well and quickly every single time. ' + w + '</p>', '<p>' + w + ' That is a common myth that has ruined a great many laptops over the years.</p>', '<p>' + w + '</p><p>This is wrong.</p>', '<p>' + w + ' Never do that.</p>', '<h4>Don’t!</h4><p>' + w + '</p>'])
    a.equal(await ask('<html><body><main>' + h + long + '</main></body></html>'), null, h);
  a.equal((await ask('<html><body><main><h2>Cleaning steps</h2><p>' + w + '</p>' + long + '</main></body></html>')).url, u);
});
test('Fred 2: a page that forwards is credited to where it really is, or not used', async () => {
  const w = 'Replace the worn flapper to stop the running toilet.', go = async url => (await S.find('How do I fix a running toilet?', 'Replace the worn flapper.', '', { search: async (_q, _m, only) => only ? [] : [{ url: 'https://www.usa.gov/repair' }], page: async () => ({ html: PAGE([w]), url }), ask: async () => backs(w) }, 9000)).found;
  const f = await go('https://www.bobvila.com/repair'); a.equal(f.name, 'Bob Vila'); a.equal(f.url, 'https://www.bobvila.com/repair');
  a.equal(await go('https://some-blog.net/repair'), null); a.equal(await go('http://www.usa.gov/repair'), null);
});
test('Fred 3: minus eighteen is not eighteen', () => {
  for (const m of ['−', '–', '‑', '-']) a.equal(S.numbersAgree('Set your freezer to 18 C.', 'Set your freezer to ' + m + '18 C.', 'What temperature should I set my freezer to?'), false, m);
  a.equal(S.numbersAgree('Set it to -18 C.', 'Set the freezer to 18 C.', 'What should my freezer be?'), false);
  a.equal(S.numbersAgree('Set it to minus 18 C.', 'Set the freezer to -18 C.', 'What should my freezer be?'), true);
  a.equal(S.numbersAgree('Keep it 3 to 4 days.', 'Keeps 3-4 days.', Q), true);
});
