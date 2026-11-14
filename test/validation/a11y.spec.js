const { test, expect } = require('@playwright/test');
const AxeBuilder = require('@axe-core/playwright').default;
const { gotoCalendar, openFirstBhairavaEvent } = require('./helpers');

function summarizeViolations(violations) {
  return violations.map((violation) => ({
    id: violation.id,
    impact: violation.impact,
    nodes: violation.nodes.length,
  }));
}

test('critical calendar flow stays free of axe violations', async ({ page }) => {
  await gotoCalendar(page);

  const pageResults = await new AxeBuilder({ page }).analyze();
  expect(summarizeViolations(pageResults.violations)).toEqual([]);

  await openFirstBhairavaEvent(page);

  const sheetResults = await new AxeBuilder({ page })
    .include('#detail .leaf')
    .analyze();

  expect(summarizeViolations(sheetResults.violations)).toEqual([]);
});
