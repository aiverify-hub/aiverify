'use strict';
const test = require('node:test'), a = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const S = require('../modules/everyday-source.cjs');
const YES = { page_tells_readers_this: 'yes' };
const PAGE = t => '<html><body><main>' + t.map(x => '<p>' + x + '</p>').join('') + '</main></body></html>';
const io = (pages, reply, hits) => ({ search: async (_q, _ms, only) => only ? [] : hits || Object.keys(pages).map(url => ({ url })), page: async u => pages[u] || '', ask: async sys => sys === S.STANDS ? YES : reply });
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
  a.equal(S.abroadOk('https://www.canada.ca/x', 'How long does ground beef keep?'), false); a.equal(S.abroadOk('https://www.canada.ca/x', 'How do I renew a passport in Canada?'), true);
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
  let asked = 0; const x = { ...io({ [U]: PAGE([GOOD]) }, null), ask: async sys => { if (sys === S.STANDS) return YES; asked++; return backs(GOOD); } };
  const got = await S.find(Q, 'unfinished', '', x, 9000, true); a.equal(asked, 0); a.equal(got.found, null);
  a.equal((await S.judge(Q, A, '', got.pages, x, 3000)).found.url, U);
  a.equal((await S.judge(Q, 'Cooked chicken keeps for nine days.', '', got.pages, x, 3000)).found, null);
});
test('asking for a video does not spoil the search', () => {
  a.equal(S.searchWords("My sink drain is clogged. Where can I find a good how-to video?"), 'My sink drain is clogged.');
  a.equal(S.searchWords('Where can I find a video?'), 'Where can I find a video?');
  a.equal(S.searchWords('Are there ways to seal a drafty door?'), 'Are there ways to seal a drafty door?');
});
test('Fred 1: the page around the sentence is read, and only a clear yes counts', async () => {
  const q = 'How do I clean my laptop screen?', w = 'Spray water directly onto your laptop screen.', u = 'https://support.apple.com/x', seen = [];
  const ask = async (h, use) => (await S.find(q, w, '', { search: async () => [{ url: u }], page: async () => '<html><body><main>' + h + '</main></body></html>', ask: async (sys, text) => { if (sys !== S.STANDS) return backs(w); seen.push(text); if (use === 'boom') throw new Error('down'); return use; } }, 9000)).found;
  // plain cases are stopped by code, whatever the AI says
  for (const h of ['<h2>Never:</h2><ul><li>' + w + '</li></ul>', '<p>Do not: ' + w + '</p>', '<h3>Common mistakes</h3><p>' + w + '</p>', '<h2>Avoid</h2><p>' + w + '</p>', '<h2>What not to do</h2><p>' + w + '</p>', '<p>' + w + '</p><p>False. It can ruin it.</p>', '<p>' + w + ' False. It can ruin it.</p>', '<p>Never do this. ' + w + '</p>'])
    a.equal(await ask(h, YES), null, h);
  const warn = '<h2>Things you should never do when cleaning your laptop screen.</h2><p>Spraying liquid can let moisture seep inside.</p><p>' + w + '</p><p>Doing so can damage it.</p>'; seen.length = 0;
  for (const use of [null, {}, { page_tells_readers_this: 'no' }, { page_tells_readers_this: 'unclear' }, { page_tells_readers_this: true }, 'boom']) a.equal(await ask(warn, use), null, JSON.stringify(use));
  for (const t of seen) { a.match(t, /Things you should never do/); a.match(t, /\[\[Spray water directly onto your laptop screen\.\]\]/); a.match(t, /Doing so can damage it/); }
  a.equal((await ask('<h2>Cleaning steps</h2><p>' + w + '</p>', YES)).url, u);
  for (const h of ['<h2>Avoid scratches</h2><p>' + w + '</p>', '<h2>Cleaning</h2><p>Do not use abrasive cleaners.</p><p>' + w + ' Do not press hard.</p>']) a.equal((await ask(h, YES)).url, u, h);
});
test('every place the sentence stands is shown, and a page repeating it too often is not used', () => {
  a.equal(S.around(['Steps', GOOD, 'Myths', GOOD], GOOD).split('[[').length, 3);
  const t = 'Check the model and read the cleaning guide. ';
  a.match(S.around([t.repeat(8) + 'The following instruction is a myth.', GOOD], GOOD), /is a myth/);
  const two = S.around([GOOD + ' ' + t.repeat(20) + 'The old instruction was wrong. ' + GOOD + ' Never do that.'], GOOD); a.match(two, /was wrong/); a.match(two, /Never do that/); a.equal(two.split('[[').length, 3);
  a.match(S.around(['Fifty cleaning mistakes', ...Array(200).fill(t), GOOD], GOOD), /Fifty cleaning mistakes/);
  a.equal(S.around(Array(5).fill(GOOD), GOOD), ''); a.equal(S.around(['Other'], GOOD), '');
});
test('Fred 2: a page that forwards is credited to where it really is, or not used', async () => {
  const w = 'Replace the worn flapper to stop the running toilet.', go = async url => (await S.find('How do I fix a running toilet?', 'Replace the worn flapper.', '', { search: async (_q, _m, only) => only ? [] : [{ url: 'https://www.usa.gov/repair' }], page: async () => ({ html: PAGE([w]), url }), ask: async sys => sys === S.STANDS ? YES : backs(w) }, 9000)).found;
  const f = await go('https://www.bobvila.com/repair'); a.equal(f.name, 'Bob Vila'); a.equal(f.url, 'https://www.bobvila.com/repair');
  a.equal(await go('https://some-blog.net/repair'), null); a.equal(await go('http://www.usa.gov/repair'), null);
});
test('Fred 3: minus eighteen is not eighteen', () => {
  for (const m of ['−', '–', '‑', '-']) a.equal(S.numbersAgree('Set your freezer to 18 C.', 'Set your freezer to ' + m + '18 C.', 'What temperature should I set my freezer to?'), false, m);
  a.equal(S.numbersAgree('Set it to -18 C.', 'Set the freezer to 18 C.', 'What should my freezer be?'), false);
  a.equal(S.numbersAgree('Set it to minus 18 C.', 'Set the freezer to -18 C.', 'What should my freezer be?'), true);
  a.equal(S.numbersAgree('Keep it 3 to 4 days.', 'Keeps 3-4 days.', Q), true);
});
test('the record says what was read, what would not open, and why no page was named', async () => {
  const x = io({ [U]: PAGE([GOOD]), 'https://www.fda.gov/a': '' }, { result: 'none' }); const page = x.page; x.page = async u => /fda/.test(u) ? { status: 403 } : page(u);
  const r = await S.find(Q, A, '', x, 9000); a.equal(r.found, null); a.equal(S.summary(r.log), 'judge; said none, not the same point; 1 of 2 pages read; not opened: fda.gov 403');
  a.equal(S.summary(null), '0 of 0 pages read'); a.equal(S.summary({ step: 'judge', judge: { result: 'SECRET' }, context: { page_tells_readers_this: 'SECRET' }, missed: ['irs.gov 403', 'x SECRET-KEY sk-1'], error: 'SECRET' }), 'judge; said other, not the same point; 0 of 0 pages read; not opened: irs.gov 403; failed');
  a.match(S.summary({ step: 'judge', error: 'The operation was aborted due to timeout' }), /no reply; .*ran out of time$/);
});
test('a site that refuses is left alone for a day, and the next trusted pages are read instead', async () => {
  S.REFUSED.clear(); const hosts = ['a.usda.gov', 'b.fda.gov', 'c.cdc.gov', 'd.nasa.gov', 'e.epa.gov', 'f.noaa.gov', 'g.nist.gov'], urls = hosts.map(h => 'https://' + h + '/x'), asked = [], except = [];
  const x = { search: async (_q, _m, only, ex) => { except.push(ex); return only ? [] : urls.map(url => ({ url })); }, page: async u => { asked.push(u); return u === urls[6] ? PAGE([GOOD]) : { status: 403 }; }, ask: async sys => sys === S.STANDS ? YES : backs(GOOD) };
  const one = await S.find(Q, A, '', x, 9000); a.equal(one.found.url, urls[6]); a.equal(asked.length, 7);
  asked.length = 0; except.length = 0; const two = await S.find(Q, A, '', x, 9000); a.equal(two.found.url, urls[6]); a.deepEqual(asked, [urls[6]]); a.ok(except[0].includes('a.usda.gov'));
  S.REFUSED.set('a.usda.gov', Date.now() - 86400001); asked.length = 0; await S.find(Q, A, '', x, 9000); a.ok(asked.includes(urls[0]), 'tried again after a day');
  S.REFUSED.clear(); await S.find(Q, A, '', { ...x, page: async () => ({ status: 500 }) }, 9000); a.equal(S.REFUSED.size, 0, 'only a refusal is remembered');
});
test('when almost every page refuses, one more search is made without those sites, and only one', async () => {
  S.REFUSED.clear(); let n = 0; const bad = 'https://a.usda.gov/x', good = 'https://food.unl.edu/x';
  const x = { search: async (_q, _m, only, ex) => { if (only) return []; n++; return ex.includes('a.usda.gov') ? [{ url: good }] : [{ url: bad }]; }, page: async u => u === good ? PAGE([GOOD]) : { status: 403 }, ask: async sys => sys === S.STANDS ? YES : backs(GOOD) };
  a.equal((await S.find(Q, A, '', x, 9000)).found.url, good); a.equal(n, 2);
  S.REFUSED.clear(); n = 0; a.equal((await S.find(Q, A, '', { ...x, search: async (_q, _m, only) => { if (only) return []; n++; return [{ url: 'https://h' + n + '.usda.gov/x' }]; } }, 9000)).found, null); a.equal(n, 2); S.REFUSED.clear();
});
test('pages from a slow second search are still read', async () => {
  S.REFUSED.clear(); const bad = 'https://a.usda.gov/x', good = 'https://food.unl.edu/x';
  const x = { search: async (_q, _m, only, ex) => { if (only) return []; if (!ex.includes('a.usda.gov')) return [{ url: bad }]; await new Promise(d => setTimeout(d, 2200)); return [{ url: good }]; }, page: async u => u === good ? PAGE([GOOD]) : { status: 403 }, ask: async sys => sys === S.STANDS ? YES : backs(GOOD) };
  a.equal((await S.find(Q, A, '', x, 6600)).found.url, good); S.REFUSED.clear();
});
test('the list of sites that refuse survives a restart, and a damaged or old list does no harm', async () => {
  const fs = require('fs'), path = require('path'), f = path.join(fs.mkdtempSync(path.join(require('os').tmpdir(), 'ref-')), 'r.json');
  S.REFUSED.clear(); S.keepIn(f); await S.find(Q, A, '', { search: async (_q, _m, only) => only ? [] : [{ url: 'https://a.usda.gov/x' }], page: async () => ({ status: 403 }), ask: async () => null }, 9000); await S.saved();
  a.ok(JSON.parse(fs.readFileSync(f, 'utf8')).some(r => r[0] === 'a.usda.gov'));
  S.REFUSED.clear(); S.keepIn(f); a.ok(S.REFUSED.has('a.usda.gov'));
  for (const bad of ['{', '{}', 'null', '[["x y",1],[5,5],null]', '[[{"toString":null},1]]', '[[["a.b"],1]]', JSON.stringify([['old.gov', Date.now() - 90000000], ['later.gov', Date.now() + 9e7]])]) { fs.writeFileSync(f, bad); S.REFUSED.clear(); a.equal(S.keepIn(f), 0, bad); }
  S.REFUSED.clear(); S.keepIn('');
});
test("a maker's page for another country is used only when that country is asked about", () => {
  const u = 'https://www.samsung.com/uk/support/x';
  a.equal(S.abroadOk(u, 'Why is my washer not draining?'), false); a.equal(S.abroadOk(u, 'Why is my washer in England not draining?'), true);
  a.equal(S.abroadOk('https://www.samsung.com/ie/support/x', 'phone warranty'), false); a.equal(S.abroadOk('https://www.samsung.com/us/support/x', 'phone warranty'), true);
  a.equal(S.abroadOk('https://www.dmv.gov/ca/x', 'car title'), true);
  for (const p of ['de', 'fr', 'de-de', 'en-gb', 'en_au', 'fr-ca']) a.equal(S.abroadOk('https://www.samsung.com/' + p + '/support/x', 'What warranty covers my washer?'), false, p);
  for (const p of ['us', 'en-us', 'us-en', 'support', 'en', 'tv', 'hc']) a.equal(S.abroadOk('https://www.samsung.com/' + p + '/x', 'What warranty covers my washer?'), true, p);
});
test('a sentence that praises incentives or tax credits is not shown when nobody asked about them', async () => {
  S.REFUSED.clear(); const line = 'In moderate climates a heat pump is a no-brainer, especially with government incentives.';
  const x = { search: async (_q, _m, only) => only ? [] : [{ url: 'https://www.familyhandyman.com/x' }], page: async () => PAGE([line]), ask: async sys => sys === S.STANDS ? YES : backs(line) };
  const r = await S.find('Should I replace my gas furnace with a heat pump?', 'Yes, in moderate climates a heat pump makes sense.', '', x, 9000);
  a.equal(r.found, null); a.match(S.summary(r.log), /^old offer/);
  const fix = 'Federal tax credits are no longer available for these purchases.', y = { ...x, page: async () => PAGE([fix]), ask: async sys => sys === S.STANDS ? YES : { ...backs(fix), result: 'differs' } };
  a.doesNotMatch(S.summary((await S.find('Should I buy solar panels now?', 'Yes, the tax credit makes it cheaper.', '', y, 9000)).log), /old offer/, 'a page that corrects the answer is not held back');
});
