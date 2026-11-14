const { test, expect } = require('@playwright/test');
const { gotoCalendar, openFirstBhairavaEvent } = require('./helpers');

/**
 * Baselines were re-recorded for the Lunar Atlas redesign. Regenerate them with:
 *   npx playwright test test/validation/visual.spec.js --update-snapshots
 * on Windows, which is the platform the committed baselines are recorded against.
 */
test.describe('stable visual surfaces', () => {
  test('masthead and hero stay visually consistent', async ({ page }) => {
    await gotoCalendar(page);

    await expect(page.locator('.masthead')).toHaveScreenshot('masthead.png', {
      animations: 'disabled',
      caret: 'hide',
      scale: 'css',
    });
  });

  test('year bands and ledger stay visually consistent', async ({ page }) => {
    await gotoCalendar(page);

    await expect(page.locator('.bands')).toHaveScreenshot('bands.png', {
      animations: 'disabled',
      caret: 'hide',
      scale: 'css',
    });

    await expect(page.locator('#ledger .yearhead')).toHaveScreenshot('ledger-head.png', {
      animations: 'disabled',
      caret: 'hide',
      scale: 'css',
    });
  });

  test('observance sheet stays visually consistent', async ({ page }) => {
    await gotoCalendar(page);
    await openFirstBhairavaEvent(page);

    await expect(page.locator('#detail .leaf')).toHaveScreenshot('observance-sheet.png', {
      animations: 'disabled',
      caret: 'hide',
      scale: 'css',
    });
  });
});
