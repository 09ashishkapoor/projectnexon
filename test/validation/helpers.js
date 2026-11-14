const { expect } = require('@playwright/test');

/**
 * Freeze the clock to a fixed IST day so the "next observance" surface and the
 * open/passed split stay deterministic. 2026-04-13 sits between the April
 * ashtami and the April new moon.
 */
async function freezeCalendarNow(page) {
  await page.addInitScript(({ fixedNow }) => {
    const OriginalDate = Date;

    class FixedDate extends OriginalDate {
      constructor(...args) {
        super(...(args.length ? args : [fixedNow]));
      }

      static now() {
        return fixedNow;
      }
    }

    FixedDate.parse = OriginalDate.parse;
    FixedDate.UTC = OriginalDate.UTC;
    globalThis.Date = FixedDate;
  }, { fixedNow: new Date('2026-04-13T00:00:00Z').valueOf() });
}

/** Land on the calendar and wait for the shell to be fully drawn. */
async function gotoCalendar(page) {
  await freezeCalendarNow(page);
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, name: /Bhairava Baba/i })).toBeVisible();
  await expect(page.locator('#ring path')).toHaveCount(62);
  await expect(page.locator('.band')).toHaveCount(5);
  await expect(page.locator('.tab')).toHaveCount(5);
  await expect(page.locator('#hero-name')).not.toBeEmpty();
  await expect(page.locator('.row').first()).toBeVisible();
}

/** Select a year by clicking its band. */
async function selectYear(page, year) {
  await page.locator(`.strip[data-year="${year}"]`).click();
  await expect(page.locator('#year-label')).toHaveText(year);
}

/** Apply a category filter. */
async function applyFilter(page, filter) {
  const tab = page.locator(`.tab[data-filter="${filter}"]`);
  await tab.click();
  await expect(tab).toHaveAttribute('aria-pressed', 'true');
}

/** Open the first Bhairava ashtami row in the sheet. */
async function openFirstBhairavaEvent(page) {
  await applyFilter(page, 'bhairava_ashtami');
  const row = page.locator('.row[data-category="bhairava_ashtami"]').first();
  await row.click();
  await expect(page.locator('#detail')).toBeVisible();
  await expect(page.locator('#d-title')).toHaveText(/ashtami/i);
  return row;
}

module.exports = {
  freezeCalendarNow,
  gotoCalendar,
  selectYear,
  applyFilter,
  openFirstBhairavaEvent,
};
