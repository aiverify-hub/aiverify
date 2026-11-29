'use strict';
// Check Video quote binding. Based on the frozen T564 rule (T537 audit output/T564_QUOTE_MATCH_COMBINED/quote-match-t564.cjs)
// plus the exact-first resolution proposed after T564 F2.
// - A quote binds only to the CITED source's SUPPLIED excerpt (never the full page, never another source).
// - Loose comparison canonicalizes only: whitespace runs = one space (ends trimmed); curly single quotes U+2018/U+2019 = ';
//   curly double quotes U+201C/U+201D = ". Nothing else (no case, dash, accent, digit or word changes; no fuzzy matching).
// - Exactly one loose occurrence binds. Zero = unbound.
// - Two or more loose occurrences: bind only if exactly one occurrence matches EXACTLY (whitespace runs still equal);
//   otherwise AMBIGUOUS and blocked.
// - The ORIGINAL excerpt substring is recovered by offsets and kept for display.
const QUOTE_MAP = { '‘': "'", '’': "'", '“': '"', '”': '"' };

function canonical(text, mapQuotes) {
  const s = [], map = []; let inSpace = false, started = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (/\s/.test(ch)) { if (started) inSpace = true; continue; }
    if (inSpace) { s.push(' '); map.push(i - 1); inSpace = false; }
    s.push(mapQuotes && QUOTE_MAP[ch] ? QUOTE_MAP[ch] : ch); map.push(i); started = true;
  }
  return { s: s.join(''), map: map };
}
function occurrences(hay, needle) { const hits = []; let from = 0; for (;;) { const k = hay.indexOf(needle, from); if (k < 0) break; hits.push(k); from = k + 1; } return hits; }

function bindQuote(quote, excerpt) {
  const qStr = String(quote || ''), eStr = String(excerpt || '');
  const q = canonical(qStr, true).s;
  if (!q) return { bound: false, reason: 'EMPTY_QUOTE' };
  const e = canonical(eStr, true);
  const hits = occurrences(e.s, q);
  if (hits.length === 0) return { bound: false, reason: 'NOT_IN_CITED_EXCERPT' };
  let hit = hits[0], resolvedBy = 'UNIQUE_MATCH';
  if (hits.length > 1) {
    // exact-first: same whitespace rule, no quote-mark mapping. Canonical strings have equal length and aligned offsets
    // (quote mapping is 1:1), so an exact hit is also a loose hit at the same index.
    const qe = canonical(qStr, false).s, ee = canonical(eStr, false);
    const exact = occurrences(ee.s, qe);
    if (exact.length !== 1) return { bound: false, reason: 'AMBIGUOUS_MULTIPLE_MATCHES', count: hits.length, exactCount: exact.length };
    hit = exact[0]; resolvedBy = 'EXACT_FIRST';
  }
  const start = e.map[hit], end = e.map[hit + q.length - 1] + 1, original = eStr.slice(start, end);
  const sq = function (t) { return t.replace(/\s+/g, ' ').trim(); };
  return { bound: true, start: start, end: end, originalSubstring: original, matchType: sq(original) === sq(qStr) ? 'EXACT' : 'TYPOGRAPHY_EQUIVALENT', resolvedBy: resolvedBy };
}
// v5102 (Cary, Revelation video, Nov 29 2026: Revelation 1:14-16 quoted nearly word for word was withheld): a Scripture excerpt
// is built as "(context) Book c:v text Book c:v text ...", so a quote running across two or more verses could never match.
// For Scripture excerpts only, the verse labels (and KJV italic-word brackets) are skipped before the same exact-match rule is
// applied; the match is then mapped back to the original excerpt. Nothing else is loosened.
function stripWithMap(text, re) {
  let out = '', map = [], last = 0, m; re.lastIndex = 0;
  while ((m = re.exec(text))) { for (let i = last; i < m.index; i++) { out += text[i]; map.push(i); } last = m.index + m[0].length; if (m[0].length === 0) re.lastIndex++; }
  for (let i = last; i < text.length; i++) { out += text[i]; map.push(i); }
  return { s: out, map };
}
const VERSE_LABEL_RE = /(\(context\)\s*)?(?:[1-3] )?[A-Z][A-Za-z]+(?: of [A-Z][A-Za-z]+| [A-Z][A-Za-z]+)? \d+:\d+\s+/g;
function bindScriptureQuote(quote, excerpt) {
  const direct = bindQuote(quote, excerpt);
  if (direct.bound) return direct;
  const eStr = String(excerpt || '');
  for (const dropBrackets of [false, true]) {
    let st = stripWithMap(eStr, VERSE_LABEL_RE);
    let q = String(quote || '');
    if (dropBrackets) { const b = stripWithMap(st.s, /[\[\]]/g); st = { s: b.s, map: b.map.map(i => st.map[i]) }; q = q.replace(/[\[\]]/g, ''); }
    const r = bindQuote(q, st.s);
    if (r.bound) {
      const start = st.map[r.start], end = st.map[r.end - 1] + 1;
      return { bound: true, start, end, originalSubstring: eStr.slice(start, end), matchType: dropBrackets ? 'SCRIPTURE_ACROSS_VERSES_NO_BRACKETS' : 'SCRIPTURE_ACROSS_VERSES', resolvedBy: r.resolvedBy };
    }
    if (r.reason === 'AMBIGUOUS_MULTIPLE_MATCHES') return r;
  }
  return direct;
}
module.exports = { bindQuote, bindScriptureQuote, canonical, QUOTE_MAP };
