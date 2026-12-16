'use strict';
// V5113 (Dec 11): the same request to the model gets the same saved reply, at no cost; a changed request is asked afresh.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs'), os = require('os'), path = require('path');
const { DEFAULTS, _internal } = require('../pipeline.cjs');

function setup() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aiv-cv-memo-'));
  const cfg = Object.assign({}, DEFAULTS, { dailyUsd: 5, totalUsd: 5 });
  let sent = 0;
  const io = { anthropic: async (p, body) => {
    if (/count_tokens/.test(p)) return { status: 200, body: JSON.stringify({ input_tokens: 100 }) };
    sent++;
    return { status: 200, body: JSON.stringify({ model: body.model, stop_reason: 'end_turn', content: [{ type: 'text', text: '{"n":' + sent + '}' }], usage: { input_tokens: 100, output_tokens: 10 } }) };
  } };
  const ctx = { cfg, io, budget: _internal.createBudget(cfg, dir)({}), memoDir: path.join(dir, 'memo') };
  return { ctx, sent: () => sent };
}
const body = text => ({ model: 'claude-sonnet-5-5', max_tokens: 100, messages: [{ role: 'user', content: text }] });

test('an identical request reuses the saved reply and makes no new call', async () => {
  const s = setup();
  const a = await _internal.callClaude(s.ctx, body('captions A'), 'claims');
  const b = await _internal.callClaude(s.ctx, body('captions A'), 'claims');
  assert.strictEqual(s.sent(), 1);
  assert.strictEqual(a.text, b.text);
  assert.strictEqual(b.memo, true);
  const c = await _internal.callClaude(s.ctx, body('captions B'), 'claims');
  assert.strictEqual(s.sent(), 2);
  assert.notStrictEqual(c.text, a.text);
});

test('no memo folder means every request is asked afresh (memo off)', async () => {
  const s = setup(); s.ctx.memoDir = '';
  await _internal.callClaude(s.ctx, body('x'), 'claims');
  await _internal.callClaude(s.ctx, body('x'), 'claims');
  assert.strictEqual(s.sent(), 2);
});
