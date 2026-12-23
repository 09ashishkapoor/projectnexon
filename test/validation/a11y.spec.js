const { test, expect } = require('@playwright/test');
const AxeBuilder = require('@axe-core/playwright').default;
const { gotoCalendar, applyFilter, openFirstBhairavaEvent } = require('./helpers');

function summarizeViolations(violations) {
  return violations.map((violation) => ({
    id: violation.id,
    impact: violation.impact,
    nodes: violation.nodes.length,
  }));
}

test('the calendar and an open date stay free of axe violations', async ({ page }) => {
  await gotoCalendar(page);
  await openFirstBhairavaEvent(page);
  const results = await new AxeBuilder({ page }).analyze();
  expect(summarizeViolations(results.violations)).toEqual([]);
});

test('highlighted major nights stay free of axe violations', async ({ page }) => {
  await gotoCalendar(page);
  await applyFilter(page, 'major');
  await page.locator('.row').first().click();
  await page.locator('.reminders summary').click();
  const results = await new AxeBuilder({ page }).analyze();
  expect(summarizeViolations(results.violations)).toEqual([]);
});

test('a year with passed dates stays free of axe violations', async ({ page }) => {
  await gotoCalendar(page);
  await page.locator('#year').selectOption('2026');
  await expect(page.locator('.item.is-past').first()).toBeVisible();
  const results = await new AxeBuilder({ page }).analyze();
  expect(summarizeViolations(results.violations)).toEqual([]);
});

for (const path of ['/privacy.html', '/missing/page']) {
  test(`${path} stays free of axe violations`, async ({ page }) => {
    await page.goto(path);
    const results = await new AxeBuilder({ page }).analyze();
    expect(summarizeViolations(results.violations)).toEqual([]);
  });
}
