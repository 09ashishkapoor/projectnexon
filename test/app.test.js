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
 * there is no `document`. That makes the date, view and ICS logic testable
 * without simulating a DOM; browser-level behaviour is covered by the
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

/* ── filtering ───────────────────────────────────────────────────────── */

test('filter counts match the dataset', () => {
  assert.equal(app.filterEvents(EVENTS, 'all').length, 173);
  assert.equal(app.filterEvents(EVENTS, 'eclipse').length, 24);
  assert.equal(app.filterEvents(EVENTS, 'bhairava_ashtami').length, 62);
  assert.equal(app.filterEvents(EVENTS, 'kali_amavasya').length, 67, '62 Amavasyas and 5 Kali Pujas');
  assert.equal(app.filterEvents(EVENTS, 'major').length, 10);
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

test('eclipses are exported at their exact time, with two reminders', () => {
  const eclipse = EVENTS.find((event) => event.date === '2027-08-02' && event.eclipse_utc);
  const ics = app.buildICS([eclipse], 'Test');
  assert.match(ics, /DTSTART:20270802T100700Z\r\n/);
  assert.doesNotMatch(ics, /VALUE=DATE/);
  assert.match(ics, /TRIGGER:-P1D\r\n/);
  assert.match(ics, /TRIGGER:-PT1H\r\n/);
});

test('all-day dates remind at 6 pm the evening before', () => {
  const ics = app.buildICS([EVENTS.find((event) => event.title === 'Kali Puja')], 'Test');
  assert.equal((ics.match(/BEGIN:VALARM/g) || []).length, 1);
  assert.match(ics, /TRIGGER:-PT6H\r\nDESCRIPTION:Kali Puja is tomorrow\r\nEND:VALARM\r\nEND:VEVENT/);
});

test('the subscription feed asks calendar apps to refresh daily', () => {
  const feed = app.buildICS(EVENTS.slice(0, 1), 'Feed', { stamp: '20261223T000000Z', feed: true });
  assert.match(feed, /REFRESH-INTERVAL;VALUE=DURATION:P1D\r\n/);
  assert.match(feed, /DTSTAMP:20261223T000000Z\r\n/);
  assert.doesNotMatch(app.buildICS(EVENTS.slice(0, 1), 'File'), /REFRESH-INTERVAL/);
});

test('tithi times read as a 12-hour clock in IST', () => {
  assert.equal(app.formatClock('2026-12-30T00:05+05:30'), '12:05 am');
  assert.equal(app.formatClock('2026-12-30T12:37+05:30'), '12:37 pm');
  assert.equal(app.formatClock('2027-02-21T04:43:00+05:30'), '4:43 am');

  const event = {
    title: 'Kala Bhairava Ashtami', category: 'bhairava_ashtami', id: 'x', date: '2026-12-31',
    tithi_start: '2026-12-30T12:37+05:30', tithi_end: '2026-12-31T12:33+05:30',
  };
  assert.equal(JSON.stringify(app.tithiRows(event)), JSON.stringify([
    ['Ashtami begins', 'Wed 30 Dec, 12:37 pm IST'],
    ['Ashtami ends', 'Thu 31 Dec, 12:33 pm IST'],
    ['Night within Ashtami', 'Wed 30 Dec'],
  ]));
  const ics = app.buildICS([event], 'Test').replace(/\r\n /g, '');
  assert.ok(ics.includes('Ashtami begins: Wed 30 Dec\\, 12:37 pm IST\\nAshtami ends: Thu 31 Dec\\, 12:33 pm IST'));
});

test('the night within Ashtami is the one whose midnight falls in the tithi', () => {
  const nights = EVENTS.filter((e) => e.category === 'bhairava_ashtami')
    .map((e) => [e.date, app.tithiRows(e)[2][1]]);
  const none = nights.filter(([, night]) => night.startsWith('None')).map(([date]) => date);
  assert.deepEqual(none, ['2026-12-01', '2028-12-09']);

  const shown = Object.fromEntries(nights);
  assert.equal(shown['2027-11-21'], 'Sat 20 Nov', 'the night before the listed date');
  assert.equal(shown['2030-11-18'], 'Mon 18 Nov', 'the listed date itself');
});

test('Amavasya names its night too, including the one that holds two midnights', () => {
  const rows = EVENTS.filter((e) => e.category === 'kali_amavasya')
    .map((e) => ({ date: e.date, row: app.tithiRows(e)[2] }));
  assert.deepEqual(
    rows.filter(({ row }) => row[1].startsWith('None')).map(({ date }) => date),
    ['2026-08-12', '2027-08-31', '2028-06-22', '2028-09-18', '2030-12-24'],
  );
  const double = rows.filter(({ row }) => row[0] === 'Nights within Amavasya');
  assert.equal(double.length, 1);
  assert.equal(double[0].date, '2027-01-07');
  assert.equal(double[0].row[1], 'Wed 6 Jan and Thu 7 Jan');

  // Kali Puja is listed by midnight, so its own date is always that night.
  EVENTS.filter((e) => e.category === 'kali_puja').forEach((e) => {
    assert.equal(app.tithiRows(e)[2][1], app.formatDate(e.date).slice(0, -5));
  });
});

test('WhatsApp messages carry the date, the time and the link', () => {
  const link = 'https://calendar.jaikhyapaparampara.com/#upasana-cal-0001';
  const message = (find) => {
    const url = new URL(app.whatsappURL(EVENTS.find(find), link));
    assert.equal(url.origin + url.pathname, 'https://wa.me/');
    return url.searchParams.get('text');
  };
  assert.match(message((e) => e.title === 'Kali Puja'),
    /^\*Kali Puja\*\nSunday, 8 November 2026\nAmavasya begins: .+ IST\nAmavasya ends: .+ IST\nNight within Amavasya: Sun 8 Nov\n\nhttps:.+#upasana-cal-0001$/);
  assert.match(message((e) => e.eclipse_utc), /\nGreatest eclipse: \d+:\d\d [ap]m IST\n\nhttps:/);
  assert.match(message((e) => e.date_end), /2026\n\nhttps:/);
});

/* ── views ───────────────────────────────────────────────────────────── */

test('upcoming dates run on across years and keep a Navaratri in progress', () => {
  const yearEnd = app.selectEvents(EVENTS, { filter: 'all', year: '', today: '2026-12-23' });
  assert.equal(yearEnd[0].date, '2026-12-31');
  assert.equal(yearEnd[1].date, '2027-01-07');

  const during = app.selectEvents(EVENTS, { filter: 'navaratri', year: '', today: '2026-10-13' });
  assert.equal(during[0].date, '2026-10-11');
});

test('a year view includes dates that have passed, and only that year', () => {
  const rows = app.selectEvents(EVENTS, { filter: 'eclipse', year: '2026', today: '2026-12-23' });
  assert.equal(rows.length, 4);
  assert.ok(rows.every((event) => event.date.startsWith('2026-')));
});

test('relative labels read naturally before, during and after a date', () => {
  const single = { date: '2026-12-31' };
  assert.equal(app.relativeLabel(single, '2026-12-23'), 'In 8 days');
  assert.equal(app.relativeLabel(single, '2026-12-30'), 'Tomorrow');
  assert.equal(app.relativeLabel(single, '2026-12-31'), 'Today');
  assert.equal(app.relativeLabel(single, '2027-01-01'), 'Passed');

  const navaratri = { date: '2026-10-11', date_end: '2026-10-19' };
  assert.equal(app.relativeLabel(navaratri, '2026-10-11'), 'Day 1 of 9');
  assert.equal(app.relativeLabel(navaratri, '2026-10-19'), 'Day 9 of 9');
  assert.equal(app.relativeLabel(navaratri, '2026-10-20'), 'Passed');
});
