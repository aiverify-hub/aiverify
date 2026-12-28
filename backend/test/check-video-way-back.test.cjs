'use strict';
// Going back from v5130 to v5129 must never show a saved "Is it real?" answer without its warning (Fred, December 16, 2026).
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), os = require('os'), path = require('path');
const SRC = fs.readFileSync(path.join(__dirname, '..', 'index.js'), 'utf8').replace(/\r\n/g, '\n');
const POLICY = 'public-beta-6 2026-12-11', ID = 'dQw4w9WgXcQ';
// The saved-answer reader exactly as it stands in v5129 (8188e08).
const old = pub => pub && pub.ok === true && pub.policy === POLICY && pub.video && pub.video.videoId === ID ? pub : null;
function reader(env) {
  const a = SRC.indexOf('function checkVideoPolicyOkPh1('), b = SRC.indexOf('\n', a), c = SRC.indexOf('function checkVideoStaleRealPh1('), d = SRC.indexOf('function v5114VideoDelivery(');
  assert.ok(a > 0 && c > 0 && d > c);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aiv-back-'));
  return new Function('require', 'fs', 'path', 'process', 'CHECK_VIDEO_RUNS_DIR_PH1', 'CHECK_VIDEO_PUBLIC_POLICY_PH1', SRC.slice(a, b) + '\n' + SRC.slice(c, d) + '\nreturn {get:checkVideoSavedGetPh1,put:checkVideoSavedPutPh1,file:checkVideoSavedFilePh1};')(() => require('../modules/check-video/pipeline.cjs'), fs, path, { env, pid: 1 }, dir, POLICY);
}
const on = { GEMINI_API_KEY: 'x' }, base = { ok: true, video: { videoId: ID } };
const real = (o, at) => Object.assign({}, base, { policy: POLICY + ' real-1', realCheck: Object.assign({ real: 'real', danger: 'Do not copy this.', at: at || new Date().toISOString() }, o) });
test('v5130 answers are kept and reused by v5130, and skipped by v5129', () => {
  for (const pub of [real({}), Object.assign({}, base, { policy: POLICY + ' real-1', talkOnly: true, outOfScope: true })]) {
    const r = reader(on); r.put(ID, pub); assert.ok(r.get(ID)); assert.equal(old(JSON.parse(fs.readFileSync(r.file(ID), 'utf8'))), null);
  }
});
test('faith answers keep the same mark, so both versions still share them', () => { const r = reader(on), pub = Object.assign({}, base, { policy: POLICY }); r.put(ID, pub); assert.ok(r.get(ID)); assert.ok(old(pub)); });
test('a "real" answer without the new mark is never saved or shown', () => { const r = reader(on); r.put(ID, Object.assign(real({}), { policy: POLICY })); assert.equal(r.get(ID), null); });
test('switched off, saved answers are not shown either; unsettled ones are redone after 30 days', () => {
  const day = n => new Date(Date.now() - n * 86400000).toISOString(), keep = (env, pub) => { const r = reader(env); r.put(ID, pub); return !!r.get(ID); };
  assert.equal(keep({}, real({})), false); assert.equal(keep({ GEMINI_API_KEY: 'x', AIV_CHECK_VIDEO_REAL: '0' }, real({})), false);
  assert.equal(keep(on, real({ real: 'not_established' }, day(29))), true); assert.equal(keep(on, real({ real: 'not_established' }, day(31))), false); assert.equal(keep(on, real({}, day(300))), true);
});
test('a saved question back, or marks tied to the dead, is checked again once (Dec 23)', () => {
  const keep = (answer, extra) => { const r = reader(on); r.put(ID, Object.assign({}, base, { policy: POLICY, teachings: [{ answer }] }, extra)); return !!r.get(ID); };
  const back = 'Which part of Scriptures do you mean: a specific book or the whole?', tied = 'One law given to Israel forbids marks cut in the skin in connection with mourning the dead.';
  assert.equal(keep(back), false); assert.equal(keep('I need more detail. Which passage?'), false); assert.equal(keep('Can anyone earn salvation? No, salvation is a gift of grace.'), true); assert.equal(keep(tied), false); assert.equal(keep(tied, { ownCondition: true }), true);
  assert.equal(keep('Yes, Scriptures say so.'), true); assert.equal(keep('Scriptures say the mark of the beast is given on the hand or forehead.'), true);
});
