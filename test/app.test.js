const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const REPO_ROOT = path.resolve(__dirname, '..');
const APP_JS = fs.readFileSync(path.join(REPO_ROOT, 'app.js'), 'utf8');
const EVENTS = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'events.json'), 'utf8'));

/**
 * app.js exposes its pure helpers on `window.Upasana` and returns early when
 * there is no `document`. That makes the date/ICS/lunation logic testable
 * without simulating a DOM — the browser-level behaviour is covered by the
 * Playwright suite in test/validation/.
 */
function loadApp() {
  const sandbox = {
    window: {},
    console,
    TextEncoder,
    TextDecoder,
    Date,
    URL,
  };
  vm.runInNewContext(APP_JS, sandbox, { filename: 'app.js' });
  assert.ok(sandbox.window.Upasana, 'app.js should expose window.Upasana');
  return sandbox.window.Upasana;
}

const app = loadApp();

/* ── data integrity helpers used by the assertions below ─────────────── */

const moonDates = EVENTS
  .filter((event) => event.category === 'kali_amavasya')
  .map((event) => event.date)
  .sort();

const lunations = app.lunationsFor(EVENTS);

/* ── lunations ───────────────────────────────────────────────────────── */

test('lunations are derived from the calendar’s own new moons', () => {
  assert.equal(moonDates.length, 62, 'the dataset carries 62 new moons');

  // one leading partial lunation (before the first new moon) + one per interval
  assert.equal(lunations.length, 62);
  assert.equal(lunations[0].partial, true);
  assert.equal(lunations[0].end, moonDates[0]);

  const full = lunations.filter((lunation) => !lunation.partial);
  assert.equal(full.length, 61);
  full.forEach((lunation) => {
    assert.equal(lunation.start, moonDates[lunations.indexOf(lunation) - 1]);
    assert.equal(lunation.end, moonDates[lunations.indexOf(lunation)]);
  });
});

test('no lunation is anomalously long or short', () => {
  const spring2026 = lunations.find((lunation) => lunation.start === '2026-04-17');
  assert.ok(spring2026, 'the 2026-04-17 lunation exists');
  assert.equal(spring2026.end, '2026-05-16');
  assert.equal(spring2026.days, 29);
  assert.equal(spring2026.anomalous, false, 'a normal 29-day interval is not flagged');

  assert.equal(
    lunations.filter((lunation) => lunation.anomalous).length,
    0,
    'a clean dataset has no 27-day-or-shorter or 33-day-or-longer lunation',
  );
});

test('every observance lands in exactly one lunation', () => {
  const placed = lunations.reduce((sum, lunation) => sum + lunation.events.length, 0);
  assert.equal(placed, EVENTS.length, 'no event is dropped and none is counted twice');

  const ids = lunations.flatMap((lunation) => lunation.events.map((event) => event.id));
  assert.equal(new Set(ids).size, EVENTS.length);
});

test('a date belongs to the lunation whose window contains it', () => {
  const lateAshtami = EVENTS.find((event) => event.date === '2026-12-31');
  assert.ok(lateAshtami, 'the 31 Dec 2026 ashtami exists');

  const lunation = app.lunationContaining(lunations, lateAshtami.date);
  assert.equal(lunation.end, '2027-01-07');
  assert.ok(
    lunation.events.some((event) => event.id === lateAshtami.id),
    'the December event is filed under its own lunation, not under 2027'
  );
});

/* ── filtering ───────────────────────────────────────────────────────── */

test('filter counts match the dataset', () => {
  assert.equal(app.filterEvents(EVENTS, 'all').length, 168);
  assert.equal(app.filterEvents(EVENTS, 'eclipse').length, 24);
  assert.equal(app.filterEvents(EVENTS, 'bhairava_ashtami').length, 62);
  assert.equal(app.filterEvents(EVENTS, 'kali_amavasya').length, 62);
  assert.equal(app.filterEvents(EVENTS, 'navaratri').length, 20);

  const eclipses = app.filterEvents(EVENTS, 'eclipse');
  assert.ok(eclipses.every((e) => e.category === 'solar_eclipse' || e.category === 'lunar_eclipse'));
});

/* ── dates ───────────────────────────────────────────────────────────── */

test('date formatting is stable and timezone independent', () => {
  assert.equal(app.formatDate('2026-12-01'), 'Tue 1 Dec 2026');
  assert.equal(app.formatDateLong('2026-12-01'), 'Tuesday, 1 December 2026');
  assert.equal(app.formatRange('2026-09-12', '2026-09-20'), '12–20 Sep 2026');
  assert.equal(app.formatRange('2026-12-28', '2027-01-05'), '28 Dec 2026 – 5 Jan 2027');
});

test('addDays crosses month and year boundaries', () => {
  assert.equal(app.addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(app.addDays('2026-02-28', 1), '2026-03-01');
  assert.equal(app.addDays('2028-02-28', 1), '2028-02-29');
});

/* ── .ics ────────────────────────────────────────────────────────────── */

function byteLength(line) {
  return Buffer.byteLength(line, 'utf8');
}

test('buildICS produces one VEVENT per date with an exclusive DTEND', () => {
  const single = app.buildICS([EVENTS.find((e) => e.date === '2026-12-01')], 'Test');
  assert.match(single, /^BEGIN:VCALENDAR\r\n/);
  assert.match(single, /END:VCALENDAR\r\n$/);
  assert.equal((single.match(/BEGIN:VEVENT/g) || []).length, 1);
  assert.match(single, /DTSTART;VALUE=DATE:20261201/);
  assert.match(single, /DTEND;VALUE=DATE:20261202/, 'all-day DTEND is exclusive');

  const navaratri = app.buildICS([EVENTS.find((e) => e.category === 'navaratri')], 'Test');
  const start = navaratri.match(/DTSTART;VALUE=DATE:(\d{8})/)[1];
  const end = navaratri.match(/DTEND;VALUE=DATE:(\d{8})/)[1];
  assert.equal(Number(end) - Number(start), 9, 'nine nights span nine days');
});

test('buildICS escapes text and never exceeds 75 octets per line', () => {
  const ics = app.buildICS(EVENTS, 'Bhairava Baba and Ma Adya Mahakali Upasana Calendar');
  assert.equal((ics.match(/BEGIN:VEVENT/g) || []).length, EVENTS.length);

  ics.split('\r\n').forEach((line) => {
    assert.ok(byteLength(line) <= 75, `line over 75 octets: ${line.slice(0, 40)}…`);
  });

  assert.match(ics, /UID:upasana-cal-\d+@bhairava-kali-calendar/);
  assert.doesNotMatch(ics, /@bhairava-kali-calendar@bhairava-kali-calendar/);

  const escaped = app.icsText('a, b; c\\d\ne');
  assert.equal(escaped, 'a\\, b\\; c\\\\d\\ne');
});

test('foldLine never splits a multi-byte character', () => {
  const line = 'SUMMARY:' + 'काल भैरव अष्टमी '.repeat(8);
  const folded = app.foldLine(line);
  folded.split('\r\n').forEach((part) => {
    assert.ok(byteLength(part) <= 75, 'folded line stays within the octet limit');
    assert.doesNotMatch(part, /\uFFFD/, 'no replacement characters were introduced');
  });
  const unfolded = folded.split('\r\n ').join('\r\n').replace(/^SUMMARY:/, '');
  assert.ok(unfolded.includes('काल भैरव अष्टमी'), 'the payload survives folding');
});

test('short lines are not folded at all', () => {
  assert.equal(app.foldLine('SUMMARY:Amavasya'), 'SUMMARY:Amavasya');
});
