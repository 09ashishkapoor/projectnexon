/**
 * Structural guards for the shipped calendar data.
 *
 * These assertions do not re-derive astronomy; they catch the *shape* defects
 * that made it into events.json (missing lunations, duplicated dates, a
 * mislabelled Navaratri, anonymous Amavasya rows). Source-level verification
 * lives in DATA-AUDIT.md.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const { allTithiTimes } = require('../generate_tithi_times.js');

const EVENTS = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'events.json'), 'utf8'));
const DAY_MS = 86400000;
const dayNumber = (isoDate) => Date.parse(`${isoDate}T00:00:00Z`) / DAY_MS;

const datesFor = (category) => EVENTS
  .filter((event) => event.category === category)
  .map((event) => event.date)
  .sort();

/** [{ from, to, days }] for consecutive dates in an ascending list. */
function intervals(dates) {
  return dates.slice(1).map((date, index) => ({
    from: dates[index],
    to: date,
    days: dayNumber(date) - dayNumber(dates[index]),
  }));
}

// Only the two lunar categories are ordered by lunation. Eclipses and Navaratri
// windows are not consecutive new moons, so a 28–31-day rule cannot apply to
// them.
const LUNAR_CATEGORIES = ['kali_amavasya', 'bhairava_ashtami'];

test('every lunar category advances one lunation at a time (28–31 days)', () => {
  for (const category of LUNAR_CATEGORIES) {
    const dates = datesFor(category);
    assert.ok(dates.length > 0, `${category} is not empty`);

    for (const { from, to, days } of intervals(dates)) {
      assert.ok(
        days >= 28 && days <= 31,
        `${category} ${from} -> ${to} spans ${days} days; expected 28–31 (a missing or duplicated lunation)`,
      );
    }
  }
});

test('one and only one new moon per lunation, with no duplicate dates', () => {
  const moons = datesFor('kali_amavasya');
  assert.equal(new Set(moons).size, moons.length, 'Amavasya dates must be unique');

  // A lunation is delimited by two consecutive new moons. Every interval must
  // be a single lunation, so the number of intervals is exactly moons.length - 1
  // and no interval may be wider than one lunation.
  const lunations = intervals(moons);
  assert.equal(lunations.length, moons.length - 1);
  for (const { from, to, days } of lunations) {
    assert.ok(days >= 28 && days <= 31, `${from} -> ${to} spans ${days} days, not one lunation`);
  }

  // Every Amavasya row must name its lunar month; 60 anonymous "Amavasya"
  // rows were the original defect.
  const rows = EVENTS.filter((event) => event.category === 'kali_amavasya');
  for (const row of rows) {
    assert.match(
      row.title,
      /^[A-Z][A-Za-z]+(?: Adhika)? Amavasya$/,
      `${row.date} should be titled with its purnimanta lunar month, got "${row.title}"`,
    );
  }
});

test('no Krishna Ashtami gap exceeds 31 days', () => {
  for (const { from, to, days } of intervals(datesFor('bhairava_ashtami'))) {
    assert.ok(days <= 31, `${from} -> ${to} spans ${days} days; a Bhairava Ashtami is missing`);
  }
});

test('every Navaratri window is nine days and agrees with its label year', () => {
  const navaratri = EVENTS.filter((event) => event.category === 'navaratri');
  assert.equal(navaratri.length, 20, 'five years × four Navaratris');

  const perYear = {};
  for (const event of navaratri) {
    assert.ok(event.date_end, `${event.title} has a date_end`);
    assert.equal(
      dayNumber(event.date_end) - dayNumber(event.date),
      8,
      `${event.title} should run from ${event.date} through ${event.date_end} (nine days)`,
    );

    const labelYear = event.title.match(/(\d{4})$/)?.[1];
    assert.ok(labelYear, `${event.title} carries a four-digit year in its label`);
    assert.equal(
      event.date.slice(0, 4),
      labelYear,
      `${event.title} starts in ${event.date.slice(0, 4)}, not its label year ${labelYear}`,
    );
    perYear[labelYear] = (perYear[labelYear] || 0) + 1;
  }

  assert.deepEqual(Object.keys(perYear).sort(), ['2026', '2027', '2028', '2029', '2030']);
  for (const year of Object.keys(perYear)) {
    assert.equal(perYear[year], 4, `${year} should carry four Navaratris, got ${perYear[year]}`);
  }
});

test('every event id is unique and well formed', () => {
  const ids = EVENTS.map((event) => event.id);
  assert.equal(new Set(ids).size, ids.length, 'event ids are the .ics UIDs and must be unique');
  for (const id of ids) {
    assert.match(id, /^upasana-cal-\d{4}@bhairava-kali-calendar$/, `unexpected id "${id}"`);
  }
});

test('Krishna Ashtami dates follow the IST sunrise rule (DATA-AUDIT.md section 7)', () => {
  const dates = new Set(
    datesFor('bhairava_ashtami'),
  );
  const moved = [
    ['2026-03-12', '2026-03-11'],
    ['2026-05-09', '2026-05-10'],
    ['2026-11-01', '2026-11-02'],
    ['2027-01-30', '2027-01-29'],
    ['2027-04-28', '2027-04-29'],
    ['2027-05-28', '2027-05-29'],
    ['2027-10-22', '2027-10-23'],
    ['2028-02-18', '2028-02-17'],
    ['2028-04-16', '2028-04-17'],
    ['2028-08-14', '2028-08-13'],
    ['2029-01-08', '2029-01-07'],
    ['2029-12-29', '2029-12-28'],
    ['2030-04-24', '2030-04-25'],
    ['2030-07-23', '2030-07-22'],
    ['2030-10-19', '2030-10-20'],
  ];
  moved.forEach(([old, corrected]) => {
    assert.ok(dates.has(corrected), `${corrected} is Ashtami at sunrise`);
    assert.ok(!dates.has(old), `${old} is not the sunrise date`);
  });
});

test('each year marks one Kalabhairava Jayanti and one Kali Puja', () => {
  const datesTitled = (title) => EVENTS
    .filter((event) => event.title === title && event.major)
    .map((event) => event.date);
  assert.deepEqual(
    datesTitled('Kalabhairava Jayanti'),
    ['2026-12-01', '2027-11-21', '2028-11-10', '2029-11-29', '2030-11-18'],
  );
  assert.deepEqual(
    datesTitled('Kali Puja'),
    ['2026-11-08', '2027-10-28', '2028-10-17', '2029-11-05', '2030-10-26'],
  );
});

test('tithi times are reproducible and agree with drikpanchang', () => {
  const read = (file) => JSON.parse(fs.readFileSync(path.join(__dirname, '..', file), 'utf8'));
  const times = read('tithi_times.json');
  assert.deepEqual(allTithiTimes(read('tithis_2024_2030_basic.json')), times);

  // Published for New Delhi; see DATA-AUDIT.md section 7.
  const published = [
    ['Ashtami', '2027-01-29', '2027-01-29T04:02+05:30', '2027-01-30T04:57+05:30'],
    ['Ashtami', '2027-02-28', '2027-02-27T21:54+05:30', '2027-02-28T23:46+05:30'],
    ['Ashtami', '2027-04-29', '2027-04-28T12:30+05:30', '2027-04-29T15:01+05:30'],
    ['Amavasya', '2029-01-14', '2029-01-13T22:46+05:30', '2029-01-14T22:53+05:30'],
    ['Amavasya', '2029-02-13', '2029-02-12T14:34+05:30', '2029-02-13T16:00+05:30'],
  ];
  published.forEach(([name, date, start, end]) => {
    const minutesApart = (a, b) => Math.abs(Date.parse(a) - Date.parse(b)) / 60000;
    assert.ok(minutesApart(times[name][date].start, start) <= 2, `${name} ${date} begins ${start}`);
    assert.ok(minutesApart(times[name][date].end, end) <= 2, `${name} ${date} ends ${end}`);
  });
});

test('every tithi date carries times that fall on that date', () => {
  const kinds = ['bhairava_ashtami', 'kali_amavasya', 'kali_puja'];
  for (const event of EVENTS) {
    assert.equal(Boolean(event.tithi_start && event.tithi_end), kinds.includes(event.category), event.id);
    if (!event.tithi_start) continue;
    const hours = (Date.parse(event.tithi_end) - Date.parse(event.tithi_start)) / 3600000;
    assert.ok(hours > 19 && hours < 27, `${event.title} ${event.date} lasts ${hours} hours`);
    assert.ok(event.tithi_start.slice(0, 10) <= event.date && event.tithi_end.slice(0, 10) >= event.date);
  }
});
