'use strict';
const calendar = require('./holiday-dates.json');
const moons = require('./full-moon-dates.json');
const NIST = { name: 'National Institute of Standards and Technology', url: 'https://www.nist.gov/pml/owm/metric-si/si-units' };
const stepsSource = { name: 'University of Iowa', url: 'https://hwc.public-health.uiowa.edu/moving-more-in-the-workplace/ideas-for-moving-more/how-many-steps/' };
const { clock } = require('./current-clock.cjs');
const kitchen = { kind: 'kitchen', title: 'See the kitchen measurement chart', heading: 'U.S. liquid measures', rows: [
  ['1 tablespoon', '3 teaspoons'], ['1 fluid ounce', '2 tablespoons = 6 teaspoons'],
  ['1/4 cup', '4 tablespoons = 2 fluid ounces'], ['1/2 cup', '8 tablespoons = 4 fluid ounces'],
  ['1 cup', '16 tablespoons = 8 fluid ounces'], ['1 pint', '2 cups = 16 fluid ounces'],
  ['1 quart', '2 pints = 4 cups = 32 fluid ounces'], ['1 gallon', '4 quarts = 16 cups = 128 fluid ounces']
], note: 'Fluid ounces measure volume, not weight. These are U.S. liquid measures, not dry or Imperial measures.' };
const distance = { kind: 'distance', title: 'See the distance chart', heading: 'Distance', rows: [
  ['5K', '5 kilometers; about 3.107 miles'], ['10K', '10 kilometers; about 6.214 miles'],
  ['Half marathon', '21.0975 kilometers; about 13.109 miles'], ['Marathon', '42.195 kilometers; about 26.219 miles'],
  ['1 mile', '5,280 feet = 1,760 yards = 1.609344 kilometers'], ['Walking 1 mile', 'About 2,000 to 2,500 steps; varies with stride length']
], note: 'Race distances in kilometers and the mile conversion are exact; race distances in miles are rounded.' };
const unit = '(?:teaspoons?|tsp|tablespoons?|tbsp|(?:fluid )?ounces?|(?:fl )?oz|cups?|pints?|quarts?|gallons?)';
const amount = '(?:a |an |one |two |three |four |half (?:a )?|a half |quarter (?:of a |of one |a )?|a quarter |(?:1/2|1/4|3/4|\\d+(?:\\.\\d+)?) )?';
function normalized(raw) { return String(raw || '').trim().toLowerCase().replace(/[?!.]+$/, '').replace(/\s+/g, ' ').replace(/\bu\.?s\.?\s+/g, ''); }
function kitchenInput(raw) {
  const q = normalized(raw);
  const m = q.match(new RegExp('^how many (' + unit + ') (?:are there |are |is there |is )?in (' + amount + ')(' + unit + ')$'));
  if (!m) return '';
  // Bare ounces alone are ambiguous; another liquid unit is required.
  if (!/teaspoon|tsp|tablespoon|tbsp|fluid|fl oz|cup|pint|quart|gallon/.test(m[1] + ' ' + m[3])) return '';
  const n = m[2].trim(), values = { '': 1, a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, half: .5, 'half a': .5, 'a half': .5, quarter: .25, 'quarter a': .25, 'quarter of a': .25, 'quarter of one': .25, 'a quarter': .25, '1/2': .5, '1/4': .25, '3/4': .75 };
  const qty = Object.hasOwn(values, n) ? values[n] : Number(n);
  if (!Number.isFinite(qty) || qty <= 0 || qty > Number.MAX_VALUE / 768) return '';
  const expand = u => /^(?:ounces?|oz)$/.test(u) ? 'fluid ounces' : u;
  return 'How many ' + expand(m[1]) + ' in ' + qty + ' ' + expand(m[3]) + '?';
}
function distanceAnswer(raw) {
  const q = normalized(raw);
  let m = q.match(/^(?:how (?:long|far) is|what is the (?:length|distance) of|how many (?:miles|kilometers|kilometres|km) (?:are |is )?(?:in )?)\s*(?:a |an |one )?(5k|10k|half marathon|marathon)(?: (?:race|run))?(?: in (?:miles|kilometers|kilometres|km))?$/);
  if (m) { const i = ['5k','10k','half marathon','marathon'].indexOf(m[1]); return ['A 5K is 5 kilometers, or about 3.1 miles.','A 10K is 10 kilometers, or about 6.2 miles.','A half marathon is 21.0975 kilometers, or about 13.1 miles.','A marathon is 42.195 kilometers, or about 26.2 miles.'][i]; }
  m = q.match(/^how many (feet|yards|steps) (?:are there |are |is there )?in (?:a|one|1) mile$/);
  if (m) return m[1] === 'steps' ? 'About 2,000 to 2,500 walking steps make a mile, depending on stride length.' : 'One mile is ' + (m[1] === 'feet' ? '5,280 feet.' : '1,760 yards.');
  return '';
}
function closingIntent(raw) {
  const q = normalized(raw);
  const m = q.match(/^(?:is|are|will) (?:the )?(banks?|stock market|nyse|post office|usps|(?:federal |government )offices)(?: be)? (open|closed|closing)(?: (?:on|for))? (.+)$/);
  if (!m) return null;
  return { entity: /^bank/.test(m[1]) ? 'banks' : /market|nyse/.test(m[1]) ? 'market' : /post|usps/.test(m[1]) ? 'post' : 'offices', when: m[3] };
}
function addDays(day, n) { const d = new Date(day + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
function requestedDay(when, today) {
  if (['today','tomorrow','yesterday'].includes(when)) return addDays(today, { today: 0, tomorrow: 1, yesterday: -1 }[when]);
  const weekdays = ['sunday','monday','tuesday','wednesday','thursday','friday','saturday'];
  const m = when.match(/^(?:(next|this) )?(sunday|monday|tuesday|wednesday|thursday|friday|saturday)$/);
  if (m) { let delta = (weekdays.indexOf(m[2]) - new Date(today + 'T12:00:00Z').getUTCDay() + 7) % 7; if (m[1] === 'next' && delta === 0) delta = 7; return addDays(today, delta); }
  if (/^\d{4}-\d{2}-\d{2}$/.test(when)) { const d = new Date(when + 'T12:00:00Z'); return Number.isFinite(+d) && d.toISOString().slice(0, 10) === when ? when : ''; }
  const named = when.match(/^(january|february|march|april|may|june|july|august|september|october|november|december) (\d{1,2})(?:st|nd|rd|th)?(?:,? (\d{4}))?$/);
  if (named) { const mo = ['january','february','march','april','may','june','july','august','september','october','november','december'].indexOf(named[1]) + 1; const suffix = '-' + String(mo).padStart(2,'0') + '-' + named[2].padStart(2,'0');
    if (named[3]) return requestedDay(named[3] + suffix, today);
    // Use the next valid occurrence, including today (February 29 can skip years).
    for (let year = Number(today.slice(0,4)); year <= Number(today.slice(0,4)) + 8; year++) { const day = requestedDay(year + suffix, today); if (day && day >= today) return day; }
    return ''; }
  return '';
}
function dateLabel(day) { return new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', year: 'numeric', month: 'long', day: 'numeric', weekday: 'long' }).format(new Date(day + 'T12:00:00Z')); }
function holidayChart(today) {
  if (today < calendar.from || today > calendar.through) return null;
  const names = { banks: 'most banks', market: 'stock market', post: 'post offices', offices: 'federal offices' };
  const shortDate = day => new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', year: 'numeric', month: 'short', day: 'numeric', weekday: 'short' }).format(new Date(day + 'T12:00:00Z'));
  const shortName = name => name.replace('Martin Luther King Jr. Day','MLK Jr. Day').replace('Washington’s Birthday / Presidents Day','Presidents Day').replace('Juneteenth National Independence Day','Juneteenth').replace(/ observed by (?:NYSE and OPM|OPM)| observed/g,' (obs.)').replace(/ \(Saturday\)| \(Sunday\)/g,'');
  return { kind: 'holidays', title: 'See the holiday closings list', heading: 'Most banks, stock market, post offices, federal offices', through: calendar.through,
    rows: calendar.days.filter(x => x.date >= today).map(x => {
      const closed = Object.keys(names).filter(k => x[k] === 'closed');
      const status = closed.length === 4 ? 'All four closed' : closed.length === 3 && x.market === 'open' ? 'All except stock market closed' : closed.length ? 'Closed: ' + closed.map(k => names[k]).join(', ') : 'Stock market closes at 1:00 PM';
      return [shortDate(x.date) + ': ' + shortName(x.name), status, x.date];
    }),
    note: 'Times are Eastern; eligible options close at 1:15 PM on early-close days. Weekend and local hours vary; check your bank or office.' };
}
function closingAnswer(raw, today = clock().day) {
  const intent = closingIntent(raw), chart = holidayChart(today);
  if (!intent || !chart) return null;
  const day = requestedDay(intent.when, today);
  if (!day || day < calendar.from || day > calendar.through) return null;
  const row = calendar.days.find(x => x.date === day), weekday = new Date(day + 'T12:00:00Z').getUTCDay(), weekend = weekday === 0 || weekday === 6;
  const status = row ? row[intent.entity] : 'open';
  const label = (day === today ? 'today, ' : day === addDays(today,1) ? 'tomorrow, ' : '') + dateLabel(day);
  const reason = row && status !== 'open' ? ', for ' + row.name.replace(/ \(Saturday\)| \(Sunday\)/g,'') : '';
  let words;
  if (intent.entity === 'banks') words = status === 'closed' || weekday === 0 ? 'Most banks are closed ' + label + reason + '. Hours can vary, so check with your bank.' : weekday === 6 ? 'Some banks are open ' + label + ' for limited Saturday hours; others are closed. Check with your bank.' : 'Most banks are open ' + label + '. Hours can vary, so check with your bank.';
  if (intent.entity === 'market') words = status === 'closed' || weekend ? 'The stock market (NYSE) is closed ' + label + reason + '.' : status !== 'open' ? 'The stock market (NYSE) is open ' + label + ', from 9:30 AM to 1:00 PM Eastern time for ' + row.name + '. Eligible options close at 1:15 PM Eastern time.' : 'The stock market (NYSE) is open ' + label + ', from 9:30 AM to 4:00 PM Eastern time.';
  if (intent.entity === 'post') words = status === 'closed' || weekday === 0 ? 'Most post offices are closed ' + label + reason + '. Some deliveries may still operate.' : 'Post offices are normally open ' + label + '. Local' + (weekday === 6 ? ' Saturday' : '') + ' hours can vary.';
  if (intent.entity === 'offices') words = 'Most federal offices are ' + (status === 'closed' || weekend ? 'closed ' : 'open ') + label + reason + '. State and local government offices may follow different schedules.';
  return { answer: words, chart, entity: intent.entity, source: calendar.sources[intent.entity] };
}
function kitchenAnswer(raw) {
  const input = kitchenInput(raw);
  if (!input) return null;
  const m = input.match(/^How many (.+) in ([\d.e+\-]+) (.+)\?$/);
  if (!m) return null;
  const units = u => /^(teaspoon|tsp)/.test(u) ? ['teaspoon',1] : /^(tablespoon|tbsp)/.test(u) ? ['tablespoon',3] : /^(fluid ounce|fl oz)/.test(u) ? ['fluid ounce',6] : /^cup/.test(u) ? ['cup',48] : /^pint/.test(u) ? ['pint',96] : /^quart/.test(u) ? ['quart',192] : /^gallon/.test(u) ? ['gallon',768] : null;
  const target=units(m[1]), source=units(m[3]), qty=Number(m[2]);
  if (!target || !source) return null;
  const value=qty*source[1]/target[1], number=n=>String(Number(n.toPrecision(12))), label=(u,n)=>u+(n===1?'':'s');
  const original = normalized(raw).match(new RegExp(' in (' + amount + ')(' + unit + ')$'));
  const words = original[1].trim() || 'one', fraction = /half|quarter/.test(words);
  const subject = words.charAt(0).toUpperCase() + words.slice(1) + ' ' + label(source[0],fraction ? 1 : qty);
  return {answer:subject+(qty===1||fraction?' equals ':' equal ')+number(value)+' '+label(target[0],value)+'.', source:NIST};
}
function moonAnswer(raw, now = new Date()) {
  if (!/^(?:when is|what (?:date|day) is) the next full moon$/.test(normalized(raw))) return null;
  const at = new Date(now), rows = moons.utc.filter(t=>new Date(t)>=at);
  if (!Number.isFinite(+at) || at < new Date(moons.utc[0].slice(0,10)+'T00:00:00Z') || !rows.length) return null;
  const label=t=>new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',year:'numeric',month:'long',day:'numeric',hour:'numeric',minute:'2-digit',hour12:true}).format(new Date(t))+' Eastern time';
  return {answer:'The next full moon is '+label(rows[0])+'.',source:moons.source,chart:{kind:'moons',title:'See the full moon dates',heading:'Full moon dates in Eastern time',expiresAt:moons.utc.at(-1),rows:rows.map(t=>[label(t),'Full moon']),note:'Times are converted from the U.S. Naval Observatory table of Universal Time.'}};
}
function chartFor(raw, today = clock().day, now = new Date()) {
  if (kitchenInput(raw)) return kitchen;
  if (distanceAnswer(raw)) return distance;
  return closingAnswer(raw, today)?.chart || moonAnswer(raw,now)?.chart || null;
}
module.exports = { kitchenInput, kitchenAnswer, distanceAnswer, closingIntent, requestedDay, closingAnswer, chartFor, holidayChart, moonAnswer, calendar, NIST, stepsSource };
