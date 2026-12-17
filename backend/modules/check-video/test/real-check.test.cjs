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
    watch: async (_m, body) => { calls.watch++; calls.body = body; return o.watch ? o.watch(calls.watch) : { status: 200, body: JSON.stringify({ candidates: [{ content: { parts: [{ text: 'A long enough description of what is seen in the clip, with times.' }] } }], usageMetadata: { promptTokenCount: 10000, candidatesTokenCount: 500 } }) }; },
    anthropic: async (p, body) => { const search = !!body.tools; calls.claude.push(body.model + (search ? '+web' : '')); const a = replies.shift();
      if (a === 'fail') return { status: 500, body: '{}' };
      const content = [{ type: 'text', text: typeof a === 'string' ? a : JSON.stringify(a) }]; if (search) content.unshift({ type: 'web_search_tool_result', content: [{ url: 'https://news.example/1', title: 'News' }] });
      return { status: 200, body: JSON.stringify({ stop_reason: 'end_turn', model: body.model, content, usage: { input_tokens: 2000, output_tokens: 300, server_tool_use: { web_search_requests: search ? 1 : 0 } } }) }; } } };
}
const go = async o => { const f = fake(o), r = await createCheckVideo({ io: f.io, runsDir: tmp(), config: { memo: false } }).run({ url: 'https://youtu.be/dQw4w9WgXcQ' }); return { r, calls: f.calls }; };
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
  assert.equal(r.realCheck.real, 'not_established'); assert.match(r.realCheck.answer, /nothing settles it/); assert.equal(r.realCheck.why, 'The date stamp is garbled.');
});
