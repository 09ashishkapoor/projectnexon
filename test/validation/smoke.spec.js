const fs = require('node:fs');
const { test, expect } = require('@playwright/test');
const { gotoCalendar, applyFilter, openFirstBhairavaEvent } = require('./helpers');

async function downloadedText(page, trigger) {
  const [download] = await Promise.all([page.waitForEvent('download'), trigger.click()]);
  return { name: download.suggestedFilename(), text: fs.readFileSync(await download.path(), 'utf8') };
}

const yearsIn = (ics) => [...new Set([...ics.matchAll(/DTSTART(?:;VALUE=DATE)?:(\d{4})/g)].map((m) => m[1]))];

test.describe('calendar smoke flows', () => {
  test('states the next observance and how far away it is', async ({ page }) => {
    await gotoCalendar(page);
    await expect(page.locator('#next-date')).toHaveText('Friday, 17 April 2026');
    await expect(page.locator('#next-when')).toHaveText('In 4 days');
    await expect(page.locator('#next-tithi')).toContainText('Night within Amavasya');
    await expect(page.locator('#next-tithi')).toContainText('Fri 17 Apr, 5:2');
    await expect(page.locator('.murti')).toHaveJSProperty('complete', true);
    expect(await page.locator('.murti').evaluate((img) => img.naturalWidth)).toBeGreaterThan(0);
  });

  test('upcoming dates continue into the next year', async ({ page }) => {
    await gotoCalendar(page, { now: '2026-12-23T06:00:00Z' });
    await expect(page.locator('.row')).toHaveCount(8);
    await expect(page.locator('.month').nth(0)).toHaveText('December 2026');
    await expect(page.locator('.month').nth(1)).toHaveText('January 2027');
  });

  test('show more moves focus to the first new date', async ({ page }) => {
    await gotoCalendar(page);
    await page.locator('#more').click();
    await expect(page.locator('.row')).toHaveCount(16);
    await expect(page.locator('.row').nth(8)).toBeFocused();
  });

  test('filters and years scope the list without losing keyboard focus', async ({ page }) => {
    await gotoCalendar(page);
    const chip = page.locator('.chip[data-filter="eclipse"]');
    await chip.focus();
    await page.keyboard.press('Enter');
    await expect(chip).toHaveAttribute('aria-pressed', 'true');
    await expect(chip).toBeFocused();

    await page.locator('#year').selectOption('2028');
    await expect(page.locator('#list-title')).toHaveText('Dates in 2028');
    await expect(page.locator('#list-count')).toHaveText('5 dates');
    const rows = await page.locator('.row').evaluateAll((nodes) => nodes.map((n) => [n.dataset.category, n.dataset.date]));
    expect(rows.every(([category, date]) => /eclipse$/.test(category) && date.startsWith('2028'))).toBe(true);
  });

  test('major nights are highlighted and can be found on their own', async ({ page }) => {
    await gotoCalendar(page);
    await applyFilter(page, 'major');
    await expect(page.locator('.item.is-major')).toHaveCount(8);
    await expect(page.locator('.what b').nth(0)).toHaveText('Kali Puja');
    await expect(page.locator('.what b').nth(1)).toHaveText('Kalabhairava Jayanti');
    await expect(page.locator('.major-tag').first()).toHaveText('Major night');
    await page.locator('#year').selectOption('2027');
    await page.locator('.row').nth(1).click();
    await expect(page.locator('.details').nth(1)).toContainText('one day earlier, on 20 Nov 2027');
  });

  test('a date opens and closes in place from the keyboard', async ({ page }) => {
    await gotoCalendar(page);
    const row = page.locator('.row').first();
    await row.focus();
    await page.keyboard.press('Enter');
    await expect(row).toHaveAttribute('aria-expanded', 'true');
    await expect(page.locator('.details').first()).toBeVisible();
    await expect(row).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.locator('.details').first()).toBeHidden();
  });

  test('eclipses show IST in the list and UTC in the details', async ({ page }) => {
    await gotoCalendar(page);
    await applyFilter(page, 'eclipse');
    const item = page.locator('.item').first();
    await expect(item.locator('.what')).toContainText('11:16 pm IST');
    await item.locator('.row').click();
    await expect(item.locator('.details')).toContainText(/17:46 UTC/);
  });

  test('a Navaratri in progress shows its day and is not dimmed', async ({ page }) => {
    await gotoCalendar(page, { now: '2026-10-13T06:00:00Z' });
    await expect(page.locator('#next-when')).toHaveText('Day 3 of 9');
    await expect(page.locator('#next-date')).toHaveText(/^11.19 Oct 2026$/);
    await expect(page.locator('.item').first()).not.toHaveClass(/is-past/);
  });

  test('after the last published date the page says so', async ({ page }) => {
    await gotoCalendar(page, { now: '2031-01-05T06:00:00Z' });
    await expect(page.locator('#next-name')).toHaveText('All published dates have passed');
    await page.locator('#year').selectOption('2030');
    await expect(page.locator('.row')).toHaveCount(34);
  });

  test('a failed load explains itself and can be retried', async ({ page }) => {
    await page.route('**/events.json', (route) => route.abort());
    await page.goto('/');
    await expect(page.locator('#next-name')).toHaveText('The dates could not load');
    await page.unroute('**/events.json');
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(page.locator('.row')).toHaveCount(8);
    await expect(page.locator('#year option')).toHaveCount(6);
  });

  test('download follows the filter and year on screen', async ({ page }) => {
    await gotoCalendar(page);
    await applyFilter(page, 'eclipse');
    await page.locator('#year').selectOption('2028');
    await expect(page.locator('#download')).toHaveText('Download these 5 dates');
    const { name, text } = await downloadedText(page, page.locator('#download'));
    expect(name).toBe('upasana-calendar.ics');
    expect(text.match(/BEGIN:VEVENT/g)).toHaveLength(5);
    expect(yearsIn(text)).toEqual(['2028']);
  });

  test('a single date can be added to a calendar', async ({ page }) => {
    await gotoCalendar(page);
    const item = await openFirstBhairavaEvent(page);
    const { name, text } = await downloadedText(page, item.getByRole('button', { name: 'Add to calendar' }));
    expect(name).toBe('kala_bhairava_ashtami.ics');
    expect(text).toContain('DTSTART;VALUE=DATE:20260510');
  });

  test('share copies a link that opens the same date', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.addInitScript(() => Object.defineProperty(navigator, 'share', { value: undefined }));
    await gotoCalendar(page);
    const item = await openFirstBhairavaEvent(page);
    const id = await item.getAttribute('id');
    await item.getByRole('button', { name: 'Share' }).click();
    await expect(page.locator('#status')).toContainText('Link copied');
    const url = await page.evaluate(() => navigator.clipboard.readText());
    expect(url).toMatch(new RegExp(`/#${id}$`));

    const other = await context.newPage();
    await gotoCalendar(other, { path: url });
    await expect(other.locator(`#${id} .details`)).toBeVisible();
    await expect(other.locator(`#${id} .row`)).toBeInViewport();
  });

  test('WhatsApp opens with the date and its link already written', async ({ page }) => {
    await gotoCalendar(page);
    const item = await openFirstBhairavaEvent(page);
    await expect(item.locator('.tithi')).toContainText('Night within Ashtami');
    const link = item.getByRole('link', { name: 'Share on WhatsApp' });
    const text = new URL(await link.getAttribute('href')).searchParams.get('text');
    expect(text).toContain('Sunday, 10 May 2026');
    expect(text).toMatch(new RegExp(`/#${await item.getAttribute('id')}$`));
  });

  test('a shared link to a passed date opens its year', async ({ page }) => {
    await gotoCalendar(page, { path: '/#upasana-cal-0001' });
    await expect(page.locator('#year')).toHaveValue('2026');
    await expect(page.locator('#upasana-cal-0001 .details')).toBeVisible();
  });

  test('phones see the next date first, with no sideways scroll', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await gotoCalendar(page);
    await expect(page.locator('#next-date')).toBeInViewport({ ratio: 1 });
    await openFirstBhairavaEvent(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  });

  test('a nested missing page keeps its styling', async ({ page }) => {
    const response = await page.goto('/missing/page');
    expect(response.status()).toBe(404);
    await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(13, 5, 6)');
  });

  test('serves real SEO, icon, privacy, and crawler files', async ({ page }) => {
    await gotoCalendar(page);

    for (const [path, expectedType] of [
      ['/robots.txt', 'text/plain'],
      ['/sitemap.xml', 'xml'],
      ['/favicon.ico', 'image/'],
      ['/manifest.json', 'application/json'],
      ['/og-image.png', 'image/png'],
      ['/upasana-calendar.ics', 'text/calendar'],
      ['/privacy.html', 'text/html'],
    ]) {
      const response = await page.request.get(path);
      expect(response.ok(), path).toBeTruthy();
      expect(response.headers()['content-type'], path).toContain(expectedType);
    }

    await page.goto('/privacy.html');
    await expect(page.getByRole('heading', { name: /privacy/i })).toBeVisible();
  });
});
