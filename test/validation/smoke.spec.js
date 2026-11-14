const { test, expect } = require('@playwright/test');
const { gotoCalendar, selectYear, applyFilter, openFirstBhairavaEvent } = require('./helpers');

test.describe('calendar smoke flows', () => {
  test('draws the ring, five year bands and the first ledger year', async ({ page }) => {
    await gotoCalendar(page);

    await expect(page.locator('.tab')).toHaveCount(5);
    await expect(page.locator('.band')).toHaveCount(5);
    await expect(page.locator('#ring path')).toHaveCount(62);
    await expect(page.locator('#ring text')).toContainText(['2026', '2027', '2028', '2029', '2030']);
    await expect(page.locator('#year-label')).toHaveText('2026');
    await expect(page.locator('.lun-h h3').first()).toContainText('Lunation');

    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      'href',
      'https://calendar.jaikhyapaparampara.com/'
    );
    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
      'content',
      'https://calendar.jaikhyapaparampara.com/og-image.png'
    );
  });

  test('the next observance is stated with a day count', async ({ page }) => {
    await gotoCalendar(page);

    // frozen at 2026-04-13 IST: the next date in the dataset is the 17 April new moon
    await expect(page.locator('#hero-when')).toContainText('17 Apr 2026');
    await expect(page.locator('#hero-count')).toHaveText('4');
    await expect(page.locator('#hero-count-unit')).toHaveText('days away');
  });

  test('year bands switch the ledger and expose pressed state', async ({ page }) => {
    await gotoCalendar(page);

    await selectYear(page, '2028');
    await expect(page.locator('.band.is-sel .yr')).toHaveText('2028');
    await expect(page.locator('.strip[data-year="2028"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('.strip[data-year="2026"]')).toHaveAttribute('aria-pressed', 'false');
    await expect(page.locator('.row').first()).toHaveAttribute('data-date', /^2028-/);
  });

  test('filters scope the ledger and report a count', async ({ page }) => {
    await gotoCalendar(page);

    await applyFilter(page, 'eclipse');
    await expect(page.locator('.tab[data-filter="all"]')).toHaveAttribute('aria-pressed', 'false');
    await expect(page.locator('#year-meta')).toHaveText(/^\d+ dates$/);

    const categories = await page
      .locator('.row')
      .evaluateAll((rows) => rows.map((row) => row.dataset.category));
    expect(categories.length).toBeGreaterThan(0);
    expect(new Set(categories)).toEqual(new Set(['lunar_eclipse', 'solar_eclipse']));
  });

  test('passing dates collapse behind one row', async ({ page }) => {
    await gotoCalendar(page);

    const toggle = page.locator('.pastbox > button');
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    const before = await page.locator('.row').count();

    await toggle.click();
    await expect(page.locator('.pastbox > button')).toHaveAttribute('aria-expanded', 'true');
    expect(await page.locator('.row').count()).toBeGreaterThan(before);
  });

  test('the observance sheet traps focus, restores it, and inerting the page', async ({ page }) => {
    await gotoCalendar(page);
    await applyFilter(page, 'bhairava_ashtami');

    const row = page.locator('.row[data-category="bhairava_ashtami"]').first();
    await row.click();

    const sheet = page.locator('#detail');
    const closeBtn = page.locator('#d-close');
    const icsBtn = page.locator('#d-ics');
    await expect(sheet).toBeVisible();
    await expect(page.locator('.hero')).toHaveJSProperty('inert', true);

    await icsBtn.focus();
    await page.keyboard.press('Tab');
    await expect(closeBtn).toBeFocused();

    await page.keyboard.press('Shift+Tab');
    await expect(icsBtn).toBeFocused();

    await page.keyboard.press('Escape');
    await expect(sheet).toBeHidden();
    await expect(row).toBeFocused();
    await expect(page.locator('.hero')).toHaveJSProperty('inert', false);
  });

  test('eclipse sheet shows IST and UTC greatest-eclipse times', async ({ page }) => {
    await gotoCalendar(page);
    await applyFilter(page, 'eclipse');
    await page.locator('.row[data-category="lunar_eclipse"], .row[data-category="solar_eclipse"]')
      .first().click();

    await expect(page.locator('#d-desc')).toContainText(/IST/);
    await expect(page.locator('#d-desc')).toContainText(/UTC/);
    await expect(page.locator('#d-facts')).toContainText(/eclipse/i);
  });

  test('serves real SEO, icon, privacy, and crawler files', async ({ page }) => {
    await gotoCalendar(page);

    for (const [path, expectedType] of [
      ['/robots.txt', 'text/plain'],
      ['/sitemap.xml', 'xml'],
      ['/favicon.ico', 'image/'],
      ['/manifest.json', 'application/json'],
      ['/og-image.png', 'image/png'],
      ['/privacy.html', 'text/html'],
    ]) {
      const response = await page.request.get(path);
      expect(response.ok(), path).toBeTruthy();
      expect(response.headers()['content-type'], path).toContain(expectedType);
    }

    await page.goto('/privacy.html');
    await expect(page.getByRole('heading', { name: /privacy/i })).toBeVisible();
  });

  test('exports the whole filtered calendar', async ({ page }) => {
    await gotoCalendar(page);

    const download = page.waitForEvent('download');
    await page.locator('#export').click();

    expect((await download).suggestedFilename()).toBe('upasana-calendar.ics');
  });

  test('exports a single observance from the sheet', async ({ page }) => {
    await gotoCalendar(page);
    await openFirstBhairavaEvent(page);

    await expect(page.locator('#d-src a')).toHaveCount(3);

    const single = page.waitForEvent('download');
    await page.locator('#d-ics').click();

    expect((await single).suggestedFilename()).toBe('kala_bhairava_ashtami.ics');
  });
});
