'use strict';
// BE_AIV_v5113 (Cary, Dec 11): Supporting Scriptures (top 3) + Additional Scriptures, no passage twice, saved selections.
// Run: node --test backend/test/scripture-dropdowns.test.cjs   (no API keys or network needed)
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs'), os = require('os'), path = require('path');

const store = fs.mkdtempSync(path.join(os.tmpdir(), 'aiv-v5113-test-'));
process.env.AIV_TEST_EXPORTS = '1';
process.env.AIV_ANALYTICS_STORAGE_DIR = store;
process.env.PORT = '0';
for (const k of ['OPENAI_API_KEY', 'ANTHROPIC_API_KEY', 'GEMINI_API_KEY']) delete process.env[k];
const B = require('../index.js');
test.after(() => { try { B.server.close(); } catch (_e) {} setTimeout(() => process.exit(0), 50).unref(); });

const Q = 'Is it wrong to gossip about my coworker?';
const conn = (quote = 'gossip about my coworker') => ({ kind: 'moral_question', inputQuote: quote, reason: 'The passage speaks of talebearing.' });
const ref = (reference, c = conn()) => ({ reference, connection: c });
const parsed = refs => ({ requestHash: B.v3700IntegrityHash(Q), helpful: true, directBible: false, references: refs });

test('the first three are Supporting Scriptures; the rest are kept as Additional Scriptures in order', () => {
  const a = B.v5020AuditBiblicalSupport(Q, parsed([ref('Proverbs 11:13'), ref('Proverbs 16:28'), ref('Leviticus 19:16'), ref('Proverbs 20:19'), ref('James 4:11'), ref('Proverbs 26:20')]));
  assert.ok(a.decision, JSON.stringify(a.errors));
  assert.deepStrictEqual(a.decision.references.map(r => r.reference), ['Proverbs 11:13', 'Proverbs 16:28', 'Leviticus 19:16']);
  assert.deepStrictEqual(a.decision.additional.map(r => r.reference), ['Proverbs 20:19', 'James 4:11', 'Proverbs 26:20']);
  assert.ok(a.decision.additional.every(r => r.text === B.v5021ReviewLocalPassage(r.reference).text), 'verse text comes from the local corpus');
});

test('an Additional passage that repeats or overlaps one above, or lacks a valid connection, is dropped alone', () => {
  const a = B.v5020AuditBiblicalSupport(Q, parsed([ref('Proverbs 11:13'), ref('Proverbs 16:28'), ref('Leviticus 19:16'),
    ref('Proverbs 11:12-13'), ref('Proverbs 16:28'), ref('James 4:11', conn('words not in the question')), ref('Proverbs 20:19'), { reference: 'Romans 1:29' }]));
  assert.ok(a.decision);
  assert.deepStrictEqual(a.decision.additional.map(r => r.reference), ['Proverbs 20:19']);
});

test('the top three keep the strict rule: one bad connection there still rejects the whole selection', () => {
  const a = B.v5020AuditBiblicalSupport(Q, parsed([ref('Proverbs 11:13'), ref('Proverbs 16:28', conn('not in the input')), ref('Leviticus 19:16'), ref('Proverbs 20:19')]));
  assert.strictEqual(a.decision, null);
});

test('more than ten ranked passages is refused', () => {
  const refs = ['Proverbs 11:13', 'Proverbs 16:28', 'Leviticus 19:16', 'Proverbs 20:19', 'James 4:11', 'Proverbs 26:20', 'Proverbs 18:8', 'Psalms 15:3', 'Psalms 101:5', 'Romans 1:29', '1 Timothy 5:13'].map(r => ref(r));
  assert.strictEqual(B.v5020AuditBiblicalSupport(Q, parsed(refs)).decision, null);
});

test('final lists: no passage twice on a page; no Additional Scriptures without Supporting Scriptures', () => {
  const v = r => ({ reference: r, text: B.v5021ReviewLocalPassage(r).text });
  const c = { status: 'ANSWERED', answer: 'Yes. James 4:11 — ' + B.v5021ReviewLocalPassage('James 4:11').text, policyScripturesT310: [v('Proverbs 11:13'), v('Proverbs 16:28')],
    additionalScripturesV5113: [v('Proverbs 11:13'), v('Proverbs 16:27-28'), v('James 4:11'), v('Proverbs 20:19'), v('Proverbs 20:19')] };
  B.v5113ScriptureLists(c, 'a question not saved anywhere 1');
  assert.deepStrictEqual(c.additionalScripturesV5113.map(r => r.reference), ['Proverbs 20:19']);
  // A reference only named in the answer's sentence does not show the verse, so it stays in the list.
  const e = { status: 'ANSWERED', answer: 'Yes, Scriptures warn against speaking evil of one another (James 4:11).', policyScripturesT310: [v('Proverbs 11:13')], additionalScripturesV5113: [v('James 4:11')] };
  B.v5113ScriptureLists(e, 'a question not saved anywhere 3');
  assert.deepStrictEqual(e.additionalScripturesV5113.map(r => r.reference), ['James 4:11']);
  const d = { status: 'ANSWERED', answer: 'x', policyScripturesT310: [], additionalScripturesV5113: [v('Proverbs 20:19')] };
  B.v5113ScriptureLists(d, 'a question not saved anywhere 2');
  assert.strictEqual(d.additionalScripturesV5113, undefined);
});

test('a saved selection is reused for the same question, ignoring capitals, spacing and end punctuation', () => {
  const q = 'Is lying a sin?';
  assert.strictEqual(B.v5113QuestionKey(q), B.v5113QuestionKey('  is LYING a   sin '));
  assert.notStrictEqual(B.v5113QuestionKey(q), B.v5113QuestionKey('Is lying never a sin?'));
  const c1 = { kind: 'moral_question', inputQuote: 'lying', reason: 'r' };
  B.v5113StoreWrite(q, { decision: { status: 'helpful', directBible: false, references: [{ reference: 'Proverbs 12:22', connection: c1 }, { reference: 'Colossians 3:9', connection: c1 }], additional: [{ reference: 'Ephesians 4:25' }] } });
  const d = B.v5113StoredDecision('is lying a sin');
  assert.ok(d && d.savedSelectionV5113);
  assert.deepStrictEqual(d.references.map(r => r.reference), ['Proverbs 12:22', 'Colossians 3:9']);
  assert.deepStrictEqual(d.additional.map(r => r.reference), ['Ephesians 4:25']);
  assert.strictEqual(d.references[0].text, B.v5021ReviewLocalPassage('Proverbs 12:22').text);
  // The saved quote was "Is lying a sin?" style wording; a different-capitals request still reuses it, re-bound to its words.
  const c3 = { kind: 'moral_question', inputQuote: 'Is cheating a sin?', reason: 'r' };
  B.v5113StoreWrite('Is cheating a sin?', { decision: { status: 'helpful', directBible: false, references: [{ reference: 'Proverbs 11:1', connection: c3 }], additional: [] } });
  const d3 = B.v5113StoredDecision('  IS CHEATING A SIN ');
  assert.ok(d3, 'reused across capitals and punctuation');
  assert.strictEqual(d3.references[0].connection.inputQuote, '  IS CHEATING A SIN ');
  // A saved connection quote must be in the words actually asked, or the saved selection is not used.
  const c2 = { kind: 'moral_question', inputQuote: 'Is lying', reason: 'r' };
  B.v5113StoreWrite('Is stealing a sin', { decision: { status: 'helpful', directBible: false, references: [{ reference: 'Exodus 20:15', connection: c2 }], additional: [] } });
  assert.strictEqual(B.v5113StoredDecision('Is stealing a sin'), null);
  // The first saved value wins.
  B.v5113StoreWrite(q, { decision: { status: 'not_helpful', directBible: false, references: [] } });
  assert.strictEqual(B.v5113StoredDecision(q).status, 'helpful');
});

test('the answer engine\'s own passages and the extras are kept as Additional Scriptures when the selection is applied', () => {
  const v = r => ({ reference: r, text: B.v5021ReviewLocalPassage(r).text });
  const d = B.v5020AuditBiblicalSupport(Q, parsed([ref('Proverbs 11:13'), ref('Proverbs 16:28'), ref('Leviticus 19:16'), ref('Proverbs 20:19')])).decision;
  const c = { status: 'ANSWERED', answer: 'Yes, Scriptures call gossip sin.', policyScripturesT310: [v('Proverbs 11:13'), v('Romans 1:29-30'), v('James 4:11')], supportingInformation: '' };
  B.V5003_POLICY_CONTEXT.run({ raw: Q, state: {}, biblicalSupportV5016: d }, () => B.v5016ApplyBiblicalSupport(Q, c));
  assert.deepStrictEqual(c.policyScripturesT310.map(r => r.reference), ['Proverbs 11:13', 'Proverbs 16:28', 'Leviticus 19:16']);
  assert.deepStrictEqual(c.additionalScripturesV5113.map(r => r.reference), ['Proverbs 20:19', 'Romans 1:29-30', 'James 4:11']);
  // Without a valid optional selection at publication, the Additional list goes with the Supporting one.
  const e = Object.assign({}, c);
  B.V5003_POLICY_CONTEXT.run({ raw: Q, state: {}, biblicalSupportV5016: { status: 'unavailable', input: Q, references: [] } }, () => B.v5038OptionalScripturePublication(Q, e));
  assert.strictEqual(e.policyScripturesT310.length, 0);
  assert.strictEqual(e.additionalScripturesV5113, undefined);
});

test('Claude text calls put the fixed rules first, marked for prompt caching', () => {
  const b = B.v5102ClaudeTextBody({ instructions: 'Answer the moral question.', input: 'Is gossip a sin?', text: { format: { type: 'json_object' } } });
  assert.ok(Array.isArray(b.system) && b.system.length === 2);
  assert.deepStrictEqual(b.system[0].cache_control, { type: 'ephemeral' });
  assert.ok(/^Emergencies:/.test(b.system[0].text) && /Safety principles/.test(b.system[0].text));
  assert.ok(!/Answer the moral question/.test(b.system[0].text), 'per-call instructions are not inside the cached block');
  assert.ok(/Answer the moral question/.test(b.system[1].text) && /Return only one JSON object/.test(b.system[1].text));
  const b2 = B.v5102ClaudeTextBody({ instructions: 'Something else entirely.', input: 'Can dogs eat grapes?' });
  assert.strictEqual(b2.system[0].text, b.system[0].text, 'the cached block is identical across calls');
});
