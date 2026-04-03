---
id: testing/playwright-patterns
name: Playwright Pattern Compliance
scope: testing
severity: error
overridable: false
badExample: |
  // Raw selectors in test files
  await page.click(".invoice-row .btn-primary");
  await page.fill("#customer-name", "Test");
  await page.waitForTimeout(2000);
goodExample: |
  // Page object with accessible selectors
  const invoicePage = new InvoiceListPage(page);
  await invoicePage.clickCreate();
  await createPage.fillCustomerName("Test");
  await expect(createPage.heading).toBeVisible();
---

All Playwright tests must follow the QA team's established patterns. These are non-negotiable:

**Page Object Model required.** Tests never use raw selectors (`page.click()`, `page.fill()`, `page.locator()`) directly. All page interactions go through page objects that extend `BasePage`.

**Accessible selectors only.** Page objects use `getByRole`, `getByLabel`, `getByText`, `getByPlaceholder`, `getByAltText`, or `getByTitle`. CSS selectors, XPath, and `data-testid` are last-resort only and require a justifying comment.

**No waitForTimeout.** Never use `page.waitForTimeout()` or `sleep()`. Use Playwright's built-in auto-waiting, `waitForResponse`, `waitForURL`, or explicit `expect()` assertions which auto-retry.

**Fixtures for setup.** Test data is created via fixtures with API helpers, not through UI interactions. Every fixture that creates data must clean it up.

**Test isolation.** Every test is independent — no shared mutable state, no test ordering dependencies, no reliance on data from other tests.

**Deterministic data.** Test data uses fixed values, not random generators. Every test run with the same code produces the same results.

These patterns are defined in detail in the `team/qa/playwright-foundations` skill. Load it before writing any Playwright tests.
