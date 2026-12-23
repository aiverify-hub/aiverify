'use strict';
// Turns a web page into text away from the main server, with a hard memory limit set by its owner (everyday-source.cjs),
// so a large page can neither fill the server's memory nor hold up other visitors.
const { parentPort } = require('node:worker_threads'), H = require('./check-video/html-text.cjs');
parentPort.on('message', m => {
  let out = null;
  // Only the words come back, and only as many as a normal long page has.
  try { const html = Buffer.from(m.html).toString('utf8'); out = { lines: H.mainContentText(html).slice(0, 100000), all: H.htmlToText(html, { chrome: false }).slice(0, 130000) }; } catch (_e) {}
  parentPort.postMessage({ id: m.id, out });
});
