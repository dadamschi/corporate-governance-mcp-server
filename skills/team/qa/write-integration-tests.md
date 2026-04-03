---
id: team/qa/write-integration-tests
name: Write Playwright Integration Tests
description: "QA-governed workflow for writing Playwright integration tests — covers multi-step user flows, cross-page journeys, state management, and service interaction verification."
category: coding-workflow
scope: team
teams:
  - qa
  - payments
  - frontend
  - platform
  - billing
version: "1.0.0"
suggestedTools:
  - get_project_context
  - get_skill
tags:
  - playwright
  - integration
  - testing
  - flows
  - qa
---

You are writing Playwright integration tests. These tests validate complete user workflows that span multiple pages, API calls, and system interactions. They prove that the pieces work together, not just individually.

**Before starting**, load the `team/qa/playwright-foundations` skill for infrastructure patterns.

## When to Write Integration Tests

Write integration tests for:
- End-to-end user journeys (signup → onboarding → first action)
- Multi-step workflows (create invoice → send → customer pays → marked paid)
- Cross-feature interactions (changing a setting that affects another feature)
- Critical business flows (anything where a bug means lost revenue or broken trust)

Do NOT use integration tests for:
- Testing individual UI components (use UI tests)
- Testing API contracts (use API tests)
- Testing edge cases of a single function (use unit tests)

## File Structure

```
tests/integration/
├── checkout-flow.spec.ts         # One file per user journey
├── user-onboarding.spec.ts
├── invoice-lifecycle.spec.ts
└── subscription-management.spec.ts
```

Each file tests one complete user journey, possibly with variations.

## The Integration Test Pattern

```typescript
// tests/integration/invoice-lifecycle.spec.ts
import { test, expect } from "../fixtures";
import { InvoiceListPage } from "../pages/invoice-list.page";
import { InvoiceCreatePage } from "../pages/invoice-create.page";
import { InvoiceDetailPage } from "../pages/invoice-detail.page";
import { createTestInvoice, uniqueEmail } from "../helpers/data.helper";

test.describe("Invoice Lifecycle", () => {
  test("admin creates, sends, and marks an invoice as paid", async ({ adminPage }) => {
    // --- Arrange: set up page objects ---
    const listPage = new InvoiceListPage(adminPage);
    const createPage = new InvoiceCreatePage(adminPage);
    const detailPage = new InvoiceDetailPage(adminPage);

    // --- Act & Assert: walk through the journey step by step ---

    // Step 1: Navigate to invoices and create a new one
    await listPage.goto();
    await listPage.clickCreate();

    // Step 2: Fill out the invoice form
    await createPage.waitForReady();
    await createPage.fillCustomerName("Integration Test Customer");
    await createPage.fillAmount("250.00");
    await createPage.selectDueDate("2026-05-15");
    await createPage.addLineItem({
      description: "Consulting Services",
      quantity: 5,
      unitPrice: "50.00",
    });
    await createPage.submit();

    // Step 3: Verify we're on the detail page with correct data
    await detailPage.waitForReady();
    await detailPage.expectStatus("Draft");
    await detailPage.expectTotal("$250.00");
    await detailPage.expectCustomerName("Integration Test Customer");

    // Step 4: Send the invoice
    await detailPage.clickSend();
    await detailPage.confirmSendDialog();
    await detailPage.expectStatus("Sent");

    // Step 5: Mark as paid
    await detailPage.clickMarkPaid();
    await detailPage.fillPaymentDate("2026-05-10");
    await detailPage.confirmPayment();
    await detailPage.expectStatus("Paid");

    // Step 6: Verify it appears correctly in the list
    await listPage.goto();
    const invoiceNumber = await detailPage.getInvoiceNumber();
    await listPage.expectInvoiceVisible(invoiceNumber);

    // Cleanup
    await detailPage.goto();
    await detailPage.deleteInvoice();
  });

  test("member can view but not create invoices", async ({ memberPage }) => {
    const listPage = new InvoiceListPage(memberPage);

    await listPage.goto();
    await listPage.waitForReady();

    // Member should see the list but not the create button
    await expect(listPage.invoiceTable).toBeVisible();
    await expect(listPage.createButton).not.toBeVisible();
  });
});
```

## Integration Test Design Principles

### 1. Tell a Story

Each test reads like a user story from start to finish. Someone unfamiliar with the codebase should understand what the test is doing by reading it top to bottom. Use comments to mark major steps.

```typescript
// GOOD: reads like a narrative
test("new user signs up and completes onboarding", async ({ anonPage }) => {
  // User arrives at the landing page and clicks Sign Up
  // User fills out the registration form
  // User verifies their email
  // User is redirected to onboarding
  // User completes the onboarding wizard
  // User lands on the dashboard with a welcome message
});

// BAD: jumps around, unclear what the journey is
test("test onboarding", async ({ page }) => {
  await page.goto("/onboarding");
  await page.fill("#name", "Test");
  expect(await page.title()).toContain("Welcome");
});
```

### 2. Use Page Objects for Every Interaction

Tests never use raw selectors. Every page interaction goes through a page object.

```typescript
// GOOD
const loginPage = new LoginPage(page);
await loginPage.login("admin@test.com", "password");

// BAD
await page.fill("[data-testid=email]", "admin@test.com");
await page.fill("[data-testid=password]", "password");
await page.click("button[type=submit]");
```

### 3. Verify Each Step, Not Just the Final State

Don't just check that the end state is correct. Verify intermediate states to make failures easier to diagnose.

```typescript
// GOOD: know exactly which step failed
await createPage.submit();
await detailPage.waitForReady();          // Step 3 verified
await detailPage.expectStatus("Draft");   // State after creation verified
await detailPage.clickSend();
await detailPage.expectStatus("Sent");    // State after sending verified

// BAD: if this fails, you don't know where the journey broke
await createPage.submit();
await detailPage.clickSend();
await detailPage.clickMarkPaid();
await detailPage.expectStatus("Paid");    // Only checks the very end
```

### 4. Set Up Data via API, Navigate via UI

Use API helpers to create precondition data (faster, more reliable), but navigate through the UI for the journey you're actually testing.

```typescript
test("user edits an existing invoice", async ({ adminPage, adminApi }) => {
  // Setup: create the invoice via API (fast, reliable)
  const invoice = await adminApi.createInvoice(createTestInvoice());

  // Test: navigate and edit via UI (what we're actually testing)
  const detailPage = new InvoiceDetailPage(adminPage);
  await adminPage.goto(`/invoices/${invoice.id}`);
  await detailPage.waitForReady();
  await detailPage.clickEdit();
  // ... edit flow ...

  // Cleanup
  await adminApi.deleteInvoice(invoice.id);
});
```

### 5. Handle Timing Without sleep()

Never use `page.waitForTimeout()` or `sleep()`. Use Playwright's built-in waiting:

```typescript
// GOOD: wait for a specific condition
await expect(detailPage.statusBadge).toHaveText("Sent");
await page.waitForResponse((r) => r.url().includes("/api/invoices") && r.ok());

// BAD: arbitrary sleep
await page.waitForTimeout(2000);
```

## Dealing with Flaky Tests

Integration tests are the most prone to flakiness. Follow these rules:

1. **No timing assumptions** — use explicit waits on conditions, never sleeps.
2. **No order dependencies** — every test creates its own data and cleans it up.
3. **No shared mutable state** — each test gets its own browser context.
4. **Retry in CI but investigate** — the config allows 2 retries in CI, but any test that needs retries is a bug to investigate. Retries hide the problem.
5. **Use `test.slow()`** — if a test is legitimately slow (long workflow), annotate it rather than extending the global timeout.
6. **Trace on failure** — the config records traces on failure. Always check the trace when debugging a flaky test.

## Test Isolation

```typescript
// Every integration test is fully isolated:
// - Own browser context (via fixtures)
// - Own test data (created in setup, deleted in teardown)
// - No dependency on other tests
// - No dependency on data left by previous test runs

// The global setup creates auth state files once:
// tests/global-setup.ts
async function globalSetup() {
  // Login as admin, save auth state
  // Login as member, save auth state
  // These are reused by all tests via fixtures
}
```

## Required Coverage for Integration Tests

For every major user journey in the application:

1. **Happy path** — the complete journey works end to end
2. **Permission variation** — the journey respects role-based access
3. **Error recovery** — what happens when a step fails mid-journey (network error, validation error)
4. **State preservation** — if the user refreshes or navigates away and back, is state preserved correctly?
