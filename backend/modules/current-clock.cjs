'use strict';
const ZONE = 'America/New_York';
function clock(now = new Date()) {
  const date = new Date(now);
  return {
    instant: date.toISOString(),
    day: new Intl.DateTimeFormat('en-CA', { timeZone: ZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(date),
    label: new Intl.DateTimeFormat('en-US', { timeZone: ZONE, year: 'numeric', month: 'long', day: 'numeric', weekday: 'long' }).format(date),
    zone: ZONE
  };
}
function instruction(c = clock()) {
  return 'CURRENT_REQUEST_CLOCK: Today is ' + c.label + ' (' + c.zone + '). Resolve relative dates against today; preserve explicit dates/zones. Use evidence for the requested date; identify differing evidence dates. Old events do not establish current events. If current evidence is missing, say so. This date is context, not evidence. Omit date/zone from timeless answers.';
}
function payload(p, c = clock(), gemini = false) {
  p = p || {};
  const note = instruction(c);
  if (gemini) {
    const old = p.systemInstruction || {}, parts = Array.isArray(old.parts) ? old.parts : [];
    return { ...p, systemInstruction: { ...old, parts: parts.filter(x => !String(x.text || '').startsWith('CURRENT_REQUEST_CLOCK:')).concat({ text: note }) } };
  }
  const old = String(p.instructions || '').replace(/(?:\n\n)?CURRENT_REQUEST_CLOCK:[\s\S]*$/, '');
  return { ...p, instructions: (old ? old + '\n\n' : '') + note };
}
function needsDate(raw) {
  const s=String(raw||'');
  // These requests ask for meaning, a sequence, instructions or faith writing, not today's facts.
  if(/\b(?:scriptures?|bible|biblical|prayer|pray|verses?)\b/i.test(s))return false;
  if(/\b(?:next (?:number|letter|step|line|word)|what (?:does|do) .+ mean|meaning of|define |how (?:does|do) .+ work)\b/i.test(s))return false;
  // Positional/biographical 'last' and explicitly dated history are timeless.
  if(/\blast (?:book of|words of|name of|president to)\b/i.test(s))return false;
  if(/\b(?:1[0-9]{3}|20[0-9]{2})\b/.test(s) && !/\b(?:today|tomorrow|yesterday|tonight|currently|current|now|next|upcoming|this (?:week|month|year))\b/i.test(s))return false;
  const relative=/\b(?:today|tomorrow|yesterday|tonight|currently|current|last (?!(?:in|for|through|until|long|longer|forever)\b)\S+|latest|recent|newest|now|upcoming|next|this (?:week|month|year)|last (?:week|month|year)|ago)\b/i.test(s);
  if(!relative && /\b(?:1[0-9]{3}|20[0-9]{2})\b/.test(s))return false;
  return relative || /\b(?:who (?:is|are) (?:the )?(?:president|governor|mayor|prime minister|ceo)|still (?:alive|living|open)|(?:open|closed|closing) (?:on |this |next )?(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)|weather|forecast|standings|stock price|share price)\b/i.test(s);
}
module.exports = { needsDate, clock, instruction, payload, ZONE };
