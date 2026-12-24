/**
 * generate_tithi_times.js
 * Computes when each Krishna Ashtami and Amavasya begins and ends, and writes
 * tithi_times.json for generate_events.js to read.
 * Run: node generate_tithi_times.js (only needed when the tithi dates change)
 *
 * A tithi is 12 degrees of Moon-Sun elongation, so its limits are the same
 * instant everywhere on Earth. Times are written in IST, to the nearest minute.
 */

const fs = require('fs');
const path = require('path');
const { AstroTime, Ecliptic, GeoVector, Search, SearchMoonPhase } = require('astronomy-engine');

const YEARS = ['2026', '2027', '2028', '2029', '2030'];
const HOUR_MS = 3600000;
const DAY_MS = 24 * HOUR_MS;
const IST_OFFSET_MS = 330 * 60000;

const TITHIS = {
  Ashtami: { from: 264, to: 276, keep: (entry) => entry.full_name.includes('Krishna') },
  Amavasya: { from: 348, to: 0, keep: () => true },
};

function istMinute(date) {
  const minute = Math.round(date.getTime() / 60000) * 60000;
  return `${new Date(minute + IST_OFFSET_MS).toISOString().slice(0, 16)}+05:30`;
}

/** Moon-Sun elongation in degrees as seen from Earth, including aberration. */
function elongation(time) {
  const longitude = (body) => Ecliptic(GeoVector(body, time, true)).elon;
  return longitude('Moon') - longitude('Sun');
}

/**
 * When the elongation reaches `degrees`, within `limitDays` after `from`.
 * SearchMoonPhase leaves out aberration, which makes it about 40 seconds late,
 * so its answer is only the starting point.
 */
function searchElongation(degrees, from, limitDays) {
  const near = SearchMoonPhase(degrees, from, limitDays);
  if (!near) return null;
  const offset = (time) => ((elongation(time) - degrees + 900) % 360) - 180;
  const exact = Search(
    offset,
    new AstroTime(new Date(near.date.getTime() - HOUR_MS)),
    new AstroTime(new Date(near.date.getTime() + HOUR_MS)),
    { dt_tolerance_seconds: 0.1 },
  );
  return exact && exact.date;
}

/** The tithi in force at, or beginning after, dawn in India on the given date. */
function tithiTimes(date, { from, to }) {
  const dawn = new Date(`${date}T00:00:00Z`);
  const end = searchElongation(to, dawn, 3);
  const start = end && searchElongation(from, new Date(end.getTime() - 2 * DAY_MS), 2);
  if (!start) throw new Error(`No tithi found for ${date}`);
  return { start: istMinute(start), end: istMinute(end) };
}

function allTithiTimes(source) {
  return Object.fromEntries(Object.entries(TITHIS).map(([name, tithi]) => [
    name,
    Object.fromEntries(YEARS
      .flatMap((year) => source[year][name].filter(tithi.keep))
      .map((entry) => [entry.date, tithiTimes(entry.date, tithi)])),
  ]));
}

module.exports = { allTithiTimes };

if (require.main === module) {
  const source = JSON.parse(fs.readFileSync(path.join(__dirname, 'tithis_2024_2030_basic.json'), 'utf8'));
  const times = allTithiTimes(source);
  fs.writeFileSync(path.join(__dirname, 'tithi_times.json'), `${JSON.stringify(times, null, 2)}\n`, 'utf8');
  Object.entries(times).forEach(([name, dates]) => {
    console.log(`Computed ${Object.keys(dates).length} ${name} times → tithi_times.json`);
  });
}
