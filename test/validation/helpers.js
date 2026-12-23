const { expect } = require('@playwright/test');

/**
 * Freeze the clock to a fixed IST day so the next observance and the list stay
 * deterministic. 2026-04-13 sits between the April
 * ashtami and the April new moon.
 */
async function freezeCalendarNow(page, now = '2026-04-13T00:00:00Z') {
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
  }, { fixedNow: new Date(now).valueOf() });
}

/** Land on the calendar and wait for the dates to be drawn. */
async function gotoCalendar(page, { now, path = '/' } = {}) {
  await freezeCalendarNow(page, now);
  await page.goto(path);
  await expect(page.getByRole('heading', { level: 1, name: 'Upasana Calendar' })).toBeVisible();
  await expect(page.locator('#list-count')).toHaveText(/date/);
}

/** Apply a category filter. */
async function applyFilter(page, filter) {
  const chip = page.locator(`.chip[data-filter="${filter}"]`);
  await chip.click();
  await expect(chip).toHaveAttribute('aria-pressed', 'true');
}

/** Open the first Bhairava ashtami in place. */
async function openFirstBhairavaEvent(page) {
  await applyFilter(page, 'bhairava_ashtami');
  const item = page.locator('.item').first();
  await item.locator('.row').click();
  await expect(item.locator('.details')).toBeVisible();
  return item;
}

module.exports = { freezeCalendarNow, gotoCalendar, applyFilter, openFirstBhairavaEvent };
