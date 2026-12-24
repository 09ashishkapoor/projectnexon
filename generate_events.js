/**
 * generate_events.js
 * Produces events.json and the upasana-calendar.ics subscription feed
 * from raw tithi and eclipse data.
 * Run: node generate_events.js
 */

const fs = require('fs');
const path = require('path');
const { buildICS, formatClock } = require('./app.js');

// DTSTAMP for the feed. Set it to today's date whenever the data changes.
const FEED_STAMP = '20261224T000000Z';

// --- Load source data ---
const tithis = JSON.parse(fs.readFileSync(path.join(__dirname, 'tithis_2024_2030_basic.json'), 'utf8'));
const eclipses = JSON.parse(fs.readFileSync(path.join(__dirname, 'eclipses_2024_2030.json'), 'utf8'));
const specialDays = JSON.parse(fs.readFileSync(path.join(__dirname, 'special_days.json'), 'utf8'));
// Begin and end times, computed by generate_tithi_times.js.
const tithiTimes = JSON.parse(fs.readFileSync(path.join(__dirname, 'tithi_times.json'), 'utf8'));
// Frozen .ics UIDs for every event that shipped before the 2026-11 data audit.
// New events are minted from `next` upward, so existing subscribers do not get
// duplicate VEVENTs when they re-import the calendar. See DATA-AUDIT.md.
const idLedger = JSON.parse(fs.readFileSync(path.join(__dirname, 'event_ids.json'), 'utf8'));

const YEARS = ['2026', '2027', '2028', '2029', '2030'];
const events = [];
let nextId = idLedger.next;

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const IST_OFFSET_MS = 330 * 60 * 1000;
// NASA's decade tables list Terrestrial Dynamical Time, which runs ahead of UTC
// by about 69 seconds in these years.
const TD_MINUS_UTC_MS = 69 * 1000;

function dateLabel(isoDate) {
  const [year, month, day] = isoDate.split('-').map(Number);
  return `${day} ${MONTHS[month - 1]} ${year}`;
}

/** The catalogue instant exactly as NASA lists it. Also the stable UID key. */
function catalogueInstant(entry) {
  return new Date(`${entry.date}T${entry.td_greatest_eclipse_utc}Z`);
}

/** Convert the NASA greatest-eclipse instant, to the nearest minute, into its IST calendar date and display strings. */
function eclipseTiming(entry) {
  const utc = new Date(Math.round((catalogueInstant(entry) - TD_MINUS_UTC_MS) / 60000) * 60000);
  const ist = new Date(utc.getTime() + IST_OFFSET_MS);
  const utcDate = utc.toISOString().slice(0, 10);
  const istDate = ist.toISOString().slice(0, 10);
  const utcTime = utc.toISOString().slice(11, 16);

  return {
    date: istDate,
    utcDate,
    utcTime,
    eclipse_utc: utc.toISOString(),
    eclipse_ist: `${ist.toISOString().replace('.000Z', '')}+05:30`,
  };
}

const eclipseMeta = {
  lunar: {
    category: 'lunar_eclipse',
    significance: 'Lunar eclipses are considered auspicious times for inner practice, especially Kali and Bhairava upasana. The period of totality or penumbra is traditional for japa, meditation, and fasting.',
    source_links: [
      'https://eclipse.gsfc.nasa.gov/eclipse.html',
      'https://www.jaikhyapaparampara.com/articles/bloodmoon-sadhana-maa-adya-kali-U_9s_OJ_RWk/'
    ]
  },
  solar: {
    category: 'solar_eclipse',
    significance: 'Solar eclipses mark powerful solar-lunar conjunctions considered transformative in tantric practice. Many practitioners observe silence, brahmacharya, and intensified sadhana during this window.',
    source_links: ['https://eclipse.gsfc.nasa.gov/eclipse.html']
  }
};

function nextEventId() {
  return `upasana-cal-${(nextId++).toString().padStart(4, '0')}@bhairava-kali-calendar`;
}

/**
 * Stable identity for the UID ledger. Dates, titles and descriptions may be
 * corrected without changing a subscriber's UID; only a genuinely new event
 * falls through to `nextEventId`.
 */
function eventKey(event) {
  if (event.category === 'bhairava_ashtami') return `bhairava_ashtami|${event.date}`;
  if (event.category === 'kali_amavasya') return `kali_amavasya|${event.date}`;
  if (event.category === 'navaratri') {
    const year = (event.title.match(/(\d{4})$/) || [])[1];
    return `navaratri|${event.navaratri_type}|${year}`;
  }
  return `${event.category}|${event.date}`;
}

/** Purnimanta lunar-month name supplied by special_days.json, e.g. "Magha Amavasya". */
function amavasyaTitle(entry) {
  const names = (specialDays[entry.date] || '').split(',').map((name) => name.trim());
  return names.find((name) => / Amavasya$/.test(name)) || 'Amavasya';
}

function addDays(dateStr, days) {
  const date = new Date(`${dateStr}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function addEvent(event, key = eventKey(event)) {
  const frozenId = idLedger.ids[key];
  events.push({
    id: frozenId || nextEventId(),
    ...event
  });
}

function tithiFields(name, date) {
  const times = tithiTimes[name][date];
  if (!times) throw new Error(`No ${name} times for ${date}. Run: node generate_tithi_times.js`);
  return { tithi_start: times.start, tithi_end: times.end };
}

/** The Amavasya in force at the midnight that ends the given date in India. */
function midnightAmavasya(date) {
  const midnight = `${addDays(date, 1)}T00:00+05:30`;
  const match = Object.entries(tithiTimes.Amavasya)
    .find(([, times]) => times.start <= midnight && midnight < times.end);
  if (!match) throw new Error(`Amavasya is not present at midnight on ${date}`);
  return tithiFields('Amavasya', match[0]);
}

function getTithiEntries(tithiName, predicate = () => true) {
  return YEARS.flatMap((year) => {
    const entries = tithis[year]?.[tithiName] || [];
    return entries.filter(predicate);
  });
}

// ============================
// 1. Krishna Paksha Ashtami (Bhairava dates)
// ============================
const krishnaAshtamis = getTithiEntries('Ashtami', (entry) => entry.full_name.includes('Krishna'));

// Kalabhairava Jayanti is the Krishna Ashtami just before Margashirsha Amavasya.
const jayantiDates = new Set(
  getTithiEntries('Amavasya')
    .filter((entry) => amavasyaTitle(entry) === 'Margashirsha Amavasya')
    .map((entry) => krishnaAshtamis.filter((ashtami) => ashtami.date < entry.date).pop().date),
);

// Years in which panchangs that go by the evening list the Jayanti a day earlier
// than the IST sunrise rule used here. Sources are in DATA-AUDIT.md section 7.
const JAYANTI_EVENING_RULE = new Set(['2027-11-21', '2028-11-10', '2029-11-29']);

krishnaAshtamis.forEach((entry) => {
  if (jayantiDates.has(entry.date)) {
    const eveningNote = JAYANTI_EVENING_RULE.has(entry.date)
      ? ` Panchangs that go by the evening list it one day earlier, on ${dateLabel(addDays(entry.date, -1))}.`
      : '';
    addEvent({
      date: entry.date,
      title: 'Kalabhairava Jayanti',
      category: 'bhairava_ashtami',
      major: true,
      ...tithiFields('Ashtami', entry.date),
      description_short: 'The appearance day of Kalabhairava, the most important Bhairava Ashtami of the year.',
      significance: `Kalabhairava Jayanti falls on the Krishna Paksha Ashtami of Margashirsha. Fasting, night vigil, and recitation of Bhairava 1000 names or Kalabhairava Ashtakam are traditional practices.${eveningNote}`,
      source_links: [
        'https://bhairavakalikenamosthute.com/',
        'https://www.drikpanchang.com/vrats/masik-kalashtami-dates.html'
      ]
    });
    return;
  }

  addEvent({
    date: entry.date,
    title: 'Kala Bhairava Ashtami',
    category: 'bhairava_ashtami',
    ...tithiFields('Ashtami', entry.date),
    description_short: 'The sacred 8th lunar day of the dark fortnight (Krishna Paksha Ashtami), most potent for Bhairava upasana.',
    significance: 'Kala Bhairava, the Guru of Shakti Vidya and Guru Tatva within Shiva, is worshipped intensely on Krishna Paksha Ashtami. Fasting, night vigil, and recitation of Bhairava 1000 names or Kalabhairava Ashtakam are traditional practices.',
    source_links: [
      'https://bhairavakalikenamosthute.com/',
      'https://www.jaikhyapaparampara.com/articles/hey-beginner-lets-start-japa-mala-nam-jap-sankalp-set-asan-IxeSBqAdZNk/',
      'https://www.drikpanchang.com/vrats/masik-kalashtami-dates.html'
    ]
  });
});

// ============================
// 2. Amavasya (Ma Kali dates)
// ============================
getTithiEntries('Amavasya').forEach((entry) => {
  addEvent({
    date: entry.date,
    title: amavasyaTitle(entry),
    category: 'kali_amavasya',
    ...tithiFields('Amavasya', entry.date),
    description_short: 'The new moon, the most potent lunar phase for Ma Kali upasana.',
    significance: "Amavasya is the night of the new moon, when Ma Kali's energy is considered most accessible. Reading her 1000 names, sadhana, Kali puja, Nama Japa and meditation on the void are traditionally performed. A day of inner turning, deep reverence, and dissolution of ego.",
    source_links: [
      'https://www.1000namesofmakali.com/',
      'https://www.drikpanchang.com/vrats/amavasyadates.html',
      'https://www.jaikhyapaparampara.com/articles/maha-adya-kali-sadhana-sri-krishnas-adesha-defeat-kali-yuga-bhairava-kripa-GRusYQHEEBs/'
    ]
  });
});

// ============================
// 2b. Kali Puja
// ============================
// Kali Puja is kept at midnight, so its night is the one whose midnight falls in
// Kartika Amavasya. That is often the day before the sunrise-rule Amavasya.
['2026-11-08', '2027-10-28', '2028-10-17', '2029-11-05', '2030-10-26'].forEach((date) => {
  addEvent({
    date,
    title: 'Kali Puja',
    category: 'kali_puja',
    major: true,
    ...midnightAmavasya(date),
    description_short: 'The great night of Ma Kali, worshipped at midnight on Kartika Amavasya.',
    significance: 'Kali Puja is kept through the night of Kartika Amavasya, the same new moon as Diwali. Worship centres on midnight, so this date is the night when Amavasya is present at midnight in India, even when Amavasya at sunrise falls on the next day.',
    source_links: [
      'https://www.1000namesofmakali.com/',
      'https://www.prokerala.com/festivals/kali-puja.html'
    ]
  });
});

// ============================
// 3. Navaratri (start and end events for each window)
// ============================

// Start dates verified against drikpanchang's Navratri calendars (New Delhi),
// using each page's Ghatasthapana / day-1 date. The source URLs per row are in
// DATA-AUDIT.md. End = start + 8 days: a nine-day window beginning on
// Ghatasthapana (kshaya/vriddhi tithis can shift the tithi on the last day).
const navaratriData = [
  // 2026
  { start: '2026-01-19', type: 'gupt_magha', label: 'Magha Gupt Navaratri 2026' },
  { start: '2026-03-19', type: 'chaitra', label: 'Chaitra Navaratri 2026' },
  { start: '2026-07-15', type: 'gupt_ashadha', label: 'Ashadha Gupt Navaratri 2026' },
  { start: '2026-10-11', type: 'sharad', label: 'Sharad Navaratri 2026' },
  // 2027
  { start: '2027-02-07', type: 'gupt_magha', label: 'Magha Gupt Navaratri 2027' },
  { start: '2027-04-07', type: 'chaitra', label: 'Chaitra Navaratri 2027' },
  { start: '2027-07-04', type: 'gupt_ashadha', label: 'Ashadha Gupt Navaratri 2027' },
  { start: '2027-09-30', type: 'sharad', label: 'Sharad Navaratri 2027' },
  // 2028
  { start: '2028-01-27', type: 'gupt_magha', label: 'Magha Gupt Navaratri 2028' },
  { start: '2028-03-27', type: 'chaitra', label: 'Chaitra Navaratri 2028' },
  { start: '2028-06-23', type: 'gupt_ashadha', label: 'Ashadha Gupt Navaratri 2028' },
  { start: '2028-09-19', type: 'sharad', label: 'Sharad Navaratri 2028' },
  // 2029
  { start: '2029-01-15', type: 'gupt_magha', label: 'Magha Gupt Navaratri 2029' },
  { start: '2029-04-14', type: 'chaitra', label: 'Chaitra Navaratri 2029' },
  { start: '2029-07-12', type: 'gupt_ashadha', label: 'Ashadha Gupt Navaratri 2029' },
  { start: '2029-10-08', type: 'sharad', label: 'Sharad Navaratri 2029' },
  // 2030
  { start: '2030-02-03', type: 'gupt_magha', label: 'Magha Gupt Navaratri 2030' },
  { start: '2030-04-03', type: 'chaitra', label: 'Chaitra Navaratri 2030' },
  { start: '2030-07-01', type: 'gupt_ashadha', label: 'Ashadha Gupt Navaratri 2030' },
  { start: '2030-09-28', type: 'sharad', label: 'Sharad Navaratri 2030' }
];

const navaratriMeta = {
  gupt_magha: {
    description_short: 'The hidden nine nights of the Magha lunar month dedicated to the ten Mahavidyas.',
    significance: 'One of the four Gupt (hidden/secret) Navaratris, falling in the Magha Shukla Paksha. This Navaratri is especially suited for tantric sadhana and worship of the Dasha Mahavidyas, with Ma Kali primary among them. It is considered less publicly observed but highly potent for intensive inner practice.',
    source_links: ['https://www.drikpanchang.com/navratri/navratri-calendars.html']
  },
  chaitra: {
    description_short: 'The nine nights of spring, beginning on the Hindu New Year.',
    significance: 'Chaitra Navaratri marks the beginning of the new Hindu lunar year. The nine nights honor Devi in her nine forms (Navadurga). Day 1 is Pratipada with Kalasha Sthapana; Day 9 is Ram Navami, celebrated as the birth of Lord Rama. For Shakta practitioners, fierce Devi forms are honored each night.',
    source_links: ['https://www.drikpanchang.com/navratri/navratri-calendars.html']
  },
  gupt_ashadha: {
    description_short: 'The hidden nine nights of the Ashadha lunar month.',
    significance: 'The Ashadha Gupt Navaratri falls in the Ashadha Shukla Paksha, around the summer solstice. Like Magha Gupt Navaratri, it is considered ideal for Dasha Mahavidya sadhana and tantric worship. Less observed publicly, these nine nights are considered especially auspicious for Kali, Tara, and Chhinnamasta practices.',
    source_links: ['https://www.drikpanchang.com/navratri/navratri-calendars.html']
  },
  sharad: {
    description_short: 'The most widely observed nine nights in Ashwin, culminating in Dussehra.',
    significance: 'The most celebrated of the four Navaratris, falling in Ashwin Shukla Paksha after the Ashwin Amavasya. The nine nights honor Durga, Lakshmi, and Saraswati in sequence. Day 8 (Ashtami) and Day 9 (Navami) are celebrated as Durga Puja, and Day 10 is Vijaya Dashami/Dussehra, the victory of Devi over Mahishasura.',
    source_links: ['https://www.drikpanchang.com/navratri/navratri-calendars.html']
  }
};

navaratriData.forEach((navaratri) => {
  const meta = navaratriMeta[navaratri.type];

  addEvent({
    date: navaratri.start,
    date_end: addDays(navaratri.start, 8),
    title: navaratri.label,
    category: 'navaratri',
    navaratri_type: navaratri.type,
    description_short: meta.description_short,
    significance: meta.significance,
    source_links: meta.source_links
  });
});

// ============================
// 4. Eclipses
// ============================
eclipses
  .filter((entry) => entry.date >= '2026-01-01')
  .forEach((entry) => {
    const meta = eclipseMeta[entry.kind];
    const typeLabel = entry.eclipse_type.charAt(0).toUpperCase() + entry.eclipse_type.slice(1);
    const kindLabel = entry.kind === 'lunar' ? 'Lunar' : 'Solar';
    const timing = eclipseTiming(entry);

    addEvent({
      date: timing.date,
      title: `${typeLabel} ${kindLabel} Eclipse`,
      category: meta.category,
      eclipse_type: entry.eclipse_type,
      eclipse_utc: timing.eclipse_utc,
      eclipse_ist: timing.eclipse_ist,
      description_short: `${typeLabel} ${entry.kind} eclipse. Greatest eclipse ${dateLabel(timing.date)}, ${formatClock(timing.eclipse_ist)} IST (${dateLabel(timing.utcDate)}, ${timing.utcTime} UTC). Visible: ${entry.visibility}. For timings in your region, check NASA or a local source.`,
      significance: meta.significance,
      source_links: meta.source_links
    }, `${meta.category}|${catalogueInstant(entry).toISOString()}`);
  });

// ============================
// Sort all events by date
// ============================
events.sort((a, b) => a.date.localeCompare(b.date));

// Write output, one event per line: small to download, and a change to one date
// shows up as one changed line.
const outputPath = path.join(__dirname, 'events.json');
fs.writeFileSync(outputPath, `[\n${events.map((event) => JSON.stringify(event)).join(',\n')}\n]\n`, 'utf8');
console.log(`Generated ${events.length} events → events.json`);

const feedPath = path.join(__dirname, 'upasana-calendar.ics');
fs.writeFileSync(feedPath, buildICS(events, 'Upasana Calendar', { stamp: FEED_STAMP, feed: true }), 'utf8');
console.log(`Generated ${events.length} events → upasana-calendar.ics`);
