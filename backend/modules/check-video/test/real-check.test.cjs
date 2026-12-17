'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), os = require('os'), path = require('path');
const { createCheckVideo } = require('../pipeline.cjs'), R = require('../real-check.cjs');
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'aiv-real-'));
const ans = (o) => Object.assign({ kind: 'shows', shows: 'A thing.', real: 'real', could: 'yes', answer: 'It is real.', why: 'Records show it.', danger: '', sure: 95, sources: [] }, o);
// replies: one entry per Claude call; each call is recorded with its model and whether it could search.
function fake(o) {
  const calls = { claude: [], watch: 0 }, replies = (o.replies || []).slice();
  return { calls, io: {
    hasKeys: () => ({ anthropic: true, exa: true, gemini: o.gemini !== false }), listing: async () => ({ title: 'Clip', channel: 'Someone' }),
    getTranscript: async () => o.transcript || { ok: false, title: 'Clip', error: 'none', durationSec: 40, published: '2015-05-05' },
    watch: async (_m, body) => { calls.watch++; calls.body = body; return o.watch ? o.watch(calls.watch) : { status: 200, body: JSON.stringify({ candidates: [{ finishReason: 'STOP', content: { parts: [{ text: 'A long enough description of what is seen in the clip, with times.' }] } }], usageMetadata: { promptTokenCount: 10000, candidatesTokenCount: 500 } }) }; },
    anthropic: async (p, body) => { const search = !!body.tools; calls.claude.push(body.model + (search ? '+web' : '')); const a = replies.shift();
      if (a === 'fail') return { status: 500, body: '{}' };
      if (a && a.reply) return { status: 200, body: JSON.stringify(Object.assign({ stop_reason: 'end_turn', model: body.model }, a.reply)) };
      const content = [{ type: 'text', text: typeof a === 'string' ? a : JSON.stringify(a) }]; if (search) content.unshift({ type: 'web_search_tool_result', content: [{ url: 'https://news.example/1', title: 'News' }] });
      return { status: 200, body: JSON.stringify({ stop_reason: 'end_turn', model: body.model, content, usage: { input_tokens: 2000, output_tokens: 300, server_tool_use: { web_search_requests: search ? 1 : 0 } } }) }; } } };
}
const go = async o => { const f = fake(o), dir = tmp(), r = await createCheckVideo({ io: f.io, runsDir: dir, config: Object.assign({ memo: false }, o.config) }).run({ url: 'https://youtu.be/dQw4w9WgXcQ' }, o.policy ? { policy: o.policy } : undefined); return { r, calls: f.calls, dir }; };
const NOT = ans({ real: 'not_established', answer: 'Nobody has settled it.', sure: 70 });

test('an old clip the first model is sure about takes one look and no search', async () => {
  const { r, calls } = await go({ replies: [ans()] });
  assert.equal(r.ok, true); assert.equal(r.realCheck.real, 'real'); assert.deepEqual(calls.claude, ['claude-opus-5-5']); assert.ok(r.cost === undefined || r.cost.usd < 0.1); assert.match(r.summary, /^Is it real\? Real\. Could it happen\? Yes\./);
});
test('unsettled: straight to Fable with a search; sources are only pages the search returned', async () => {
  const { r, calls } = await go({ replies: [NOT, ans({ sources: ['https://news.example/1', 'https://made-up.example'] })] });
  assert.deepEqual(calls.claude, ['claude-opus-5-5', 'claude-fable-5-2+web']); assert.deepEqual(r.realCheck.links, [{ url: 'https://news.example/1', title: 'News' }]);
});
test('a recent clip, or one with no date, is always searched', async () => {
  for (const published of [new Date(Date.now() - 5 * 86400000).toISOString().slice(0, 10), '']) {
    const { calls } = await go({ transcript: { ok: false, title: 'x', published, durationSec: 40 }, replies: [ans(), ans()] }); assert.deepEqual(calls.claude, ['claude-opus-5-5', 'claude-opus-5-5+web']);
  }
});
test('a recent clip whose search fails is never called real or fake from memory', async () => {
  const { r } = await go({ transcript: { ok: false, title: 'x', published: '', durationSec: 40 }, replies: [ans({ real: 'not_real' }), 'fail', 'fail'] }); assert.equal(r.realCheck.real, 'not_established');
});
test('"not real" without enough certainty goes to Fable, and is withheld if Fable cannot answer', async () => {
  const weak = ans({ real: 'not_real', sure: 75, answer: 'It is fake.' });
  assert.equal((await go({ replies: [weak, 'fail'] })).r.realCheck.real, 'not_established');
  const { r, calls } = await go({ replies: [weak, NOT] }); assert.deepEqual(calls.claude, ['claude-opus-5-5', 'claude-fable-5-2+web']); assert.equal(r.realCheck.real, 'not_established');
});
test('something impossible is never called real', () => { assert.equal(R.readAnswer(JSON.stringify(ans({ could: 'no' }))), null); });
test('a talking video gets a plain message and no search', async () => {
  const { r, calls } = await go({ replies: [{ kind: 'talk' }] }); assert.equal(calls.claude.length, 1); assert.equal(r.realCheck, undefined); assert.equal(r.talkOnly, true); assert.match(r.summary, /mostly someone talking/);
});
test('a video that cannot be watched says so; a busy service is tried once more', async () => {
  const a = await go({ watch: () => ({ status: 403, body: '{}' }) }); assert.equal(a.r.ok, false); assert.match(a.r.error, /can't watch this video/); assert.equal(a.calls.watch, 1); assert.equal(a.calls.claude.length, 0);
  const b = await go({ watch: () => ({ status: 503, body: '{}' }) }); assert.equal(b.calls.watch, 2); assert.match(b.r.error, /try again/);
});
test('long videos: only the first two minutes are watched, and the page is told', async () => {
  const { r, calls } = await go({ transcript: { ok: false, title: 'x', published: '2015-01-01', durationSec: 900 }, replies: [ans()] });
  assert.equal(calls.body.contents[0].parts[0].videoMetadata.endOffset, '120s'); assert.equal(r.realCheck.watchedSec, 120);
});
test('without a Google key nothing changes', async () => { const { r, calls } = await go({ gemini: false }); assert.equal(calls.watch, 0); assert.equal(r.stage, 'captions'); });
test('a last look that says "not real" without being firm is shown as not established, with the signs', async () => {
  const { r } = await go({ replies: [NOT, ans({ real: 'not_real', sure: 72, answer: 'It is AI-made.', why: 'The date stamp is garbled.' })] });
  assert.equal(r.realCheck.real, 'not_established'); assert.match(r.realCheck.answer, /nothing settles it/); assert.match(r.realCheck.why, /not strong enough/); assert.ok(!/AI-made|garbled/.test(JSON.stringify(r)));
});
test('these answers carry their own policy mark, in the saved run too, so an older server skips them', async () => {
  for (const replies of [[ans({ danger: 'Do not copy this.' })], [{ kind: 'talk' }]]) {
    const { r, dir } = await go({ policy: 'p-1', replies }); assert.equal(r.policy, 'p-1 real-1');
    const f = fs.readdirSync(dir).find(n => /^run-/.test(n)); assert.equal(JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')).policy, 'p-1 real-1');
  }
  assert.equal((await go({ policy: 'p-1', gemini: false })).r.policy, 'p-1');
});
test('a search that was offered but not used settles nothing; broken science needs no search', async () => {
  const noSearch = o => ({ reply: { content: [{ type: 'text', text: JSON.stringify(ans(o)) }], usage: { input_tokens: 2000, output_tokens: 300 } } }), recent = { ok: false, title: 'x', published: '', durationSec: 40 };
  const a = await go({ transcript: recent, replies: [ans(), noSearch({}), noSearch({})] }); assert.equal(a.r.realCheck.real, 'not_established'); assert.deepEqual(a.calls.claude, ['claude-opus-5-5', 'claude-opus-5-5+web', 'claude-fable-5-2+web']);
  const b = await go({ replies: [NOT, noSearch({ real: 'not_real', could: 'no' })] }); assert.equal(b.r.realCheck.real, 'not_real');
});
test('a half-written verdict is no verdict', () => {
  for (const o of [{ why: undefined }, { why: '' }, { shows: undefined }, { sure: undefined }, { sure: 'very' }, { answer: {} }]) assert.equal(R.readAnswer(JSON.stringify(ans(o))), null);
});
test('a description that ran out of room is asked for again, and is never judged', async () => {
  const cut = { status: 200, body: JSON.stringify({ candidates: [{ finishReason: 'MAX_TOKENS', content: { parts: [{ text: 'A long description that stops in the middle of the story because it' }] } }], usageMetadata: { promptTokenCount: 10000, candidatesTokenCount: 8000 } }) };
  const { r, calls } = await go({ watch: () => cut }); assert.equal(calls.watch, 2); assert.equal(calls.claude.length, 0); assert.equal(r.ok, false); assert.match(r.error, /try again/);
});
test('spending: a full-length reply fits its reservation, a reply without a count keeps it, and the cap holds', async () => {
  const big = { reply: { content: [{ type: 'text', text: JSON.stringify(ans()) }], usage: { input_tokens: 2500, output_tokens: 8000 } } };
  const a = await go({ replies: [big] }); assert.ok(a.r.cost.ledger.filter(x => x.actual !== null).every(x => x.actual <= x.reserved), JSON.stringify(a.r.cost.ledger));
  const b = await go({ replies: [{ reply: { content: [{ type: 'text', text: JSON.stringify(ans()) }] } }] }); assert.ok(b.r.cost.usd >= 0.2);
  const paused = { reply: { stop_reason: 'pause_turn', content: [], usage: { input_tokens: 7500, output_tokens: 8000 } } };
  const c = await go({ replies: Array(12).fill(paused) }); assert.ok(c.r.cost.usd <= 1.5, String(c.r.cost.usd)); assert.equal(c.r.realCheck, undefined);
});
test("a service's own error text never reaches the visitor", async () => {
  const words = Array(900).fill('word').join(' '), f = fake({ transcript: { ok: true, text: words, title: 'T', durationSec: 600, kind: 'written' } });
  f.io.anthropic = async () => ({ status: 500, body: JSON.stringify({ error: { message: 'PROVIDER_DETAIL_TEST' } }) });
  const r = await createCheckVideo({ io: f.io, runsDir: tmp(), config: { memo: false } }).run({ url: 'https://youtu.be/dQw4w9WgXcQ' }); assert.equal(r.ok, false); assert.ok(!JSON.stringify(r).includes('PROVIDER_DETAIL'));
});
test('a key pasted with a line break or quote marks still works, and is sent clean', async () => {
  const https = require('https'), real = https.request, keep = process.env.ANTHROPIC_API_KEY, sent = [];
  https.request = (o, cb) => { sent.push(o.headers['x-api-key']); const { EventEmitter } = require('events'), q = new EventEmitter(); q.destroy = () => {}; q.end = () => setImmediate(() => { const r = new EventEmitter(); r.statusCode = 529; cb(r); r.emit('end'); }); return q; };
  process.env.ANTHROPIC_API_KEY = ' "made-up-key"\r\n';
  try {
    const r = await createCheckVideo({ io: { getTranscript: async () => ({ ok: true, text: 'word '.repeat(900), title: 'T', durationSec: 600 }) }, runsDir: tmp(), config: { memo: false } }).run({ url: 'https://youtu.be/dQw4w9WgXcQ' });
    assert.equal(r.ok, false); assert.ok(sent.length && sent.every(k => k === 'made-up-key'), JSON.stringify(sent.length));
  } finally { https.request = real; if (keep === undefined) delete process.env.ANTHROPIC_API_KEY; else process.env.ANTHROPIC_API_KEY = keep; }
});
