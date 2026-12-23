const { test, expect } = require('@playwright/test');
const { gotoCalendar, applyFilter, openFirstBhairavaEvent } = require('./helpers');

/**
 * Regenerate intentional changes with:
 *   npx playwright test test/validation/visual.spec.js --update-snapshots
 * on Windows, which is the platform the committed baselines are recorded against.
 */
const OPTIONS = { animations: 'disabled', caret: 'hide', scale: 'css' };

async function settle(page) {
  await page.evaluate(() => document.fonts.ready);
}

test.describe('stable visual surfaces', () => {
  test('header and next observance', async ({ page }) => {
    await gotoCalendar(page);
    await settle(page);
    await expect(page.locator('.site-header')).toHaveScreenshot('header.png', OPTIONS);
    await expect(page.locator('.next')).toHaveScreenshot('next.png', OPTIONS);
  });

  test('an open date', async ({ page }) => {
    await gotoCalendar(page);
    const item = await openFirstBhairavaEvent(page);
    await settle(page);
    await expect(item).toHaveScreenshot('open-date.png', OPTIONS);
  });

  test('a major night', async ({ page }) => {
    await gotoCalendar(page);
    await applyFilter(page, 'major');
    await settle(page);
    await expect(page.locator('.item').first()).toHaveScreenshot('major-night.png', OPTIONS);
  });

  test('the phone layout', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await gotoCalendar(page);
    await settle(page);
    await expect(page).toHaveScreenshot('phone.png', OPTIONS);
  });
});
