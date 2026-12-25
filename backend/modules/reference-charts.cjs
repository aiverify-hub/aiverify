'use strict';
const calendar = require('./holiday-dates.json');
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
  if (!Number.isFinite(qty) || qty <= 0) return '';
  const expand = u => /^(?:ounces?|oz)$/.test(u) ? 'fluid ounces' : u;
  return 'How many ' + expand(m[1]) + ' in ' + qty + ' ' + expand(m[3]) + '?';
}
function distanceAnswer(raw) {
  const q = normalized(raw);
  let m = q.match(/^(?:how (?:long|far) is|what is the (?:length|distance) of|how many (?:miles|kilometers|kilometres|km) (?:are |is )?(?:in )?)\s*(?:a |an |one )?(5k|10k|half marathon|marathon)(?: (?:race|run))?(?: in (?:miles|kilometers|kilometres|km))?$/);
  if (m) { const row = distance.rows[['5k','10k','half marathon','marathon'].indexOf(m[1])]; return row[0] + ': ' + row[1] + '.'; }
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
  if (named) { const mo = ['january','february','march','april','may','june','july','august','september','october','november','december'].indexOf(named[1]) + 1; return requestedDay((named[3] || today.slice(0,4)) + '-' + String(mo).padStart(2,'0') + '-' + named[2].padStart(2,'0'), today); }
  return '';
}
function dateLabel(day) { return new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', year: 'numeric', month: 'long', day: 'numeric', weekday: 'long' }).format(new Date(day + 'T12:00:00Z')); }
function holidayChart(today) {
  if (today < calendar.from || today > calendar.through) return null;
  return { kind: 'holidays', title: 'See the holiday closings list', heading: 'U.S. holiday closings through 2027', through: calendar.through,
    rows: calendar.days.filter(x => x.date >= today).map(x => [dateLabel(x.date) + ' — ' + x.name, ['Most banks (Federal Reserve): ' + x.banks, 'Stock market (NYSE): ' + x.market, 'Post office (USPS): ' + x.post, 'Federal offices (OPM): ' + x.offices].join('\n')]),
    note: 'Regular weekends: most banks are closed Sunday; Saturday bank hours vary. NYSE and most federal offices are closed Saturday and Sunday. Most post offices are closed Sunday; Saturday hours vary. Individual banks and local offices choose their hours. Essential services and some USPS deliveries may continue.' };
}
function closingAnswer(raw, today = clock().day) {
  const intent = closingIntent(raw), chart = holidayChart(today);
  if (!intent || !chart) return null;
  const day = requestedDay(intent.when, today);
  if (!day || day < calendar.from || day > calendar.through) return null;
  const row = calendar.days.find(x => x.date === day), weekday = new Date(day + 'T12:00:00Z').getUTCDay(), weekend = weekday === 0 || weekday === 6;
  const status = row ? row[intent.entity] : 'open';
  const prefix = dateLabel(day) + ' (America/New_York): ';
  let words;
  if (intent.entity === 'banks') words = status === 'closed' || weekday === 0 ? 'most banks are closed. Individual bank hours vary.' : weekday === 6 ? 'some banks open for limited Saturday hours; others are closed. Check your bank’s hours.' : 'most banks are normally open. Individual bank hours vary.';
  if (intent.entity === 'market') words = status === 'closed' || weekend ? 'the NYSE stock market is closed.' : status !== 'open' ? 'the NYSE stock market has a shortened session; it ' + status + '.' : 'the NYSE stock market has a normal trading day (9:30 AM–4:00 PM Eastern).';
  if (intent.entity === 'post') words = status === 'closed' || weekday === 0 ? 'most post offices are closed; some deliveries may still operate.' : 'post offices are normally open' + (weekday === 6 ? ' with local Saturday hours' : '') + '; local hours vary.';
  if (intent.entity === 'offices') words = status === 'closed' || weekend ? 'most federal offices are closed. State and local government offices may follow different schedules.' : 'most federal offices are normally open. State and local government offices may follow different schedules.';
  return { answer: prefix + words + (row ? ' ' + row.name + '.' : ''), chart, entity: intent.entity, source: calendar.sources[intent.entity] };
}
function chartFor(raw, today = clock().day) {
  if (kitchenInput(raw)) return kitchen;
  if (distanceAnswer(raw)) return distance;
  return closingAnswer(raw, today)?.chart || null;
}
module.exports = { kitchenInput, distanceAnswer, closingIntent, requestedDay, closingAnswer, chartFor, holidayChart, calendar };
