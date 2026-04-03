---
id: team/qa/write-ui-tests
name: Write Playwright UI Tests
description: "QA-governed workflow for writing Playwright UI tests — covers component rendering, user interactions, responsive behavior, accessibility assertions, and visual regression."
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
  - ui
  - testing
  - accessibility
  - visual
  - qa
---

You are writing Playwright UI tests. These tests validate that individual pages and features render correctly, respond to user interactions properly, work across browsers and screen sizes, and meet accessibility standards.

**Before starting**, load the `team/qa/playwright-foundations` skill for infrastructure patterns.

## When to Write UI Tests

Write UI tests for:
- New pages or major page sections
- Interactive components (forms, modals, dropdowns, drag-and-drop)
- Responsive behavior (desktop, tablet, mobile)
- Accessibility compliance
- Visual regressions on critical UI

Do NOT use UI tests for:
- API contract validation (use API tests)
- Multi-step journeys (use integration tests)
- Business logic (use unit tests)

## File Structure

```
tests/ui/
├── dashboard.ui.spec.ts        # One file per page or major feature
├── settings.ui.spec.ts
├── invoice-form.ui.spec.ts
├── navigation.ui.spec.ts
└── responsive/
    └── dashboard.responsive.spec.ts  # Responsive-specific tests
```

## The UI Test Pattern

```typescript
// tests/ui/invoice-form.ui.spec.ts
import { test, expect } from "../fixtures";
import { InvoiceCreatePage } from "../pages/invoice-create.page";

test.describe("Invoice Creation Form", () => {
  let createPage: InvoiceCreatePage;

  test.beforeEach(async ({ adminPage }) => {
    createPage = new InvoiceCreatePage(adminPage);
    await createPage.goto();
  });

  test.describe("rendering", () => {
    test("displays all required form fields", async () => {
      await expect(createPage.customerNameInput).toBeVisible();
      await expect(createPage.amountInput).toBeVisible();
      await expect(createPage.dueDatePicker).toBeVisible();
      await expect(createPage.submitButton).toBeVisible();
      await expect(createPage.cancelButton).toBeVisible();
    });

    test("submit button is disabled until required fields are filled", async () => {
      await expect(createPage.submitButton).toBeDisabled();

      await createPage.fillCustomerName("Test");
      await expect(createPage.submitButton).toBeDisabled(); // Still incomplete

      await createPage.fillAmount("100");
      await createPage.selectDueDate("2026-06-01");
      await expect(createPage.submitButton).toBeEnabled(); // Now complete
    });
  });

  test.describe("form validation", () => {
    test("shows inline error when amount is not a number", async () => {
      await createPage.fillAmount("not-a-number");
      await createPage.amountInput.blur();

      await expect(createPage.amountError).toBeVisible();
      await expect(createPage.amountError).toHaveText(/valid amount/i);
    });

    test("shows inline error when amount exceeds maximum", async () => {
      await createPage.fillAmount("10000000");
      await createPage.amountInput.blur();

      await expect(createPage.amountError).toHaveText(/maximum/i);
    });

    test("shows inline error when due date is in the past", async () => {
      await createPage.selectDueDate("2020-01-01");

      await expect(createPage.dueDateError).toHaveText(/future date/i);
    });

    test("clears error when user corrects the input", async () => {
      await createPage.fillAmount("not-a-number");
      await createPage.amountInput.blur();
      await expect(createPage.amountError).toBeVisible();

      await createPage.fillAmount("100");
      await createPage.amountInput.blur();
      await expect(createPage.amountError).not.toBeVisible();
    });
  });

  test.describe("line items", () => {
    test("adds a line item and updates the total", async () => {
      await createPage.addLineItem({
        description: "Service A",
        quantity: 2,
        unitPrice: "50.00",
      });

      await expect(createPage.lineItemCount).toHaveText("1 item");
      await expect(createPage.calculatedTotal).toHaveText("$100.00");
    });

    test("removes a line item and recalculates total", async () => {
      await createPage.addLineItem({ description: "A", quantity: 1, unitPrice: "75.00" });
      await createPage.addLineItem({ description: "B", quantity: 1, unitPrice: "25.00" });
      await expect(createPage.calculatedTotal).toHaveText("$100.00");

      await createPage.removeLineItem(0);

      await expect(createPage.lineItemCount).toHaveText("1 item");
      await expect(createPage.calculatedTotal).toHaveText("$25.00");
    });
  });

  test.describe("keyboard navigation", () => {
    test("can tab through all form fields in logical order", async ({ adminPage }) => {
      await adminPage.keyboard.press("Tab"); // → customer name
      await expect(createPage.customerNameInput).toBeFocused();

      await adminPage.keyboard.press("Tab"); // → amount
      await expect(createPage.amountInput).toBeFocused();

      await adminPage.keyboard.press("Tab"); // → due date
      await expect(createPage.dueDatePicker).toBeFocused();
    });

    test("submits form with Enter when all fields are valid", async ({ adminPage }) => {
      await createPage.fillCustomerName("Keyboard Test");
      await createPage.fillAmount("50");
      await createPage.selectDueDate("2026-06-01");

      await adminPage.keyboard.press("Enter");
      // Should navigate away from the create page
      await expect(adminPage).not.toHaveURL(/create/);
    });

    test("Escape closes the form and returns to list", async ({ adminPage }) => {
      await adminPage.keyboard.press("Escape");
      await expect(adminPage).toHaveURL(/invoices$/);
    });
  });
});
```

## Accessibility Testing

Every UI test file must include an accessibility section:

```typescript
test.describe("accessibility", () => {
  test("page has no automatically detectable accessibility violations", async ({ adminPage }) => {
    // Use axe-core for automated a11y scanning
    // Install: npm install -D @axe-core/playwright
    const { AxeBuilder } = await import("@axe-core/playwright");

    const results = await new AxeBuilder({ page: adminPage })
      .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
      .analyze();

    expect(results.violations).toEqual([]);
  });

  test("form inputs have associated labels", async () => {
    // Verify every input is findable by its label
    await expect(createPage.page.getByLabel("Customer Name")).toBeVisible();
    await expect(createPage.page.getByLabel("Amount")).toBeVisible();
    await expect(createPage.page.getByLabel("Due Date")).toBeVisible();
  });

  test("error messages are associated with their inputs via aria-describedby", async () => {
    await createPage.fillAmount("invalid");
    await createPage.amountInput.blur();

    const describedBy = await createPage.amountInput.getAttribute("aria-describedby");
    expect(describedBy).toBeTruthy();

    const errorId = await createPage.amountError.getAttribute("id");
    expect(describedBy).toBe(errorId);
  });

  test("focus is managed correctly when errors appear", async () => {
    // After submitting an invalid form, focus should move to the first error
    await createPage.submitButton.click({ force: true });

    // First invalid field should receive focus
    await expect(createPage.customerNameInput).toBeFocused();
  });
});
```

## Responsive Testing

For pages that adapt to screen size:

```typescript
// tests/ui/responsive/dashboard.responsive.spec.ts
import { test, expect } from "../../fixtures";
import { DashboardPage } from "../../pages/dashboard.page";

test.describe("Dashboard — Mobile", () => {
  test.use({ viewport: { width: 375, height: 667 } }); // iPhone SE

  test("navigation collapses into hamburger menu", async ({ adminPage }) => {
    const dashboard = new DashboardPage(adminPage);
    await dashboard.goto();

    await expect(dashboard.desktopNav).not.toBeVisible();
    await expect(dashboard.mobileMenuButton).toBeVisible();
  });

  test("hamburger menu opens and shows navigation links", async ({ adminPage }) => {
    const dashboard = new DashboardPage(adminPage);
    await dashboard.goto();

    await dashboard.mobileMenuButton.click();
    await expect(dashboard.mobileNav).toBeVisible();
    await expect(dashboard.mobileNav.getByRole("link", { name: "Invoices" })).toBeVisible();
  });

  test("data table switches to card layout", async ({ adminPage }) => {
    const dashboard = new DashboardPage(adminPage);
    await dashboard.goto();

    await expect(dashboard.desktopTable).not.toBeVisible();
    await expect(dashboard.mobileCards).toBeVisible();
  });
});

test.describe("Dashboard — Tablet", () => {
  test.use({ viewport: { width: 768, height: 1024 } }); // iPad

  test("sidebar is collapsed but expandable", async ({ adminPage }) => {
    const dashboard = new DashboardPage(adminPage);
    await dashboard.goto();

    await expect(dashboard.sidebarCollapsed).toBeVisible();
    await dashboard.sidebarToggle.click();
    await expect(dashboard.sidebarExpanded).toBeVisible();
  });
});
```

## Loading and Error States

Every page must test these states:

```typescript
test.describe("loading states", () => {
  test("shows skeleton/spinner while data is loading", async ({ adminPage }) => {
    // Intercept API call and delay it
    await adminPage.route("**/api/v2/invoices*", async (route) => {
      await new Promise((r) => setTimeout(r, 1000));
      await route.continue();
    });

    const listPage = new InvoiceListPage(adminPage);
    await listPage.goto();

    // Skeleton should be visible during loading
    await expect(listPage.loadingSkeleton).toBeVisible();

    // After data loads, skeleton disappears and content appears
    await expect(listPage.loadingSkeleton).not.toBeVisible();
    await expect(listPage.invoiceTable).toBeVisible();
  });
});

test.describe("error states", () => {
  test("shows error message when API fails", async ({ adminPage }) => {
    // Intercept API call and return error
    await adminPage.route("**/api/v2/invoices*", (route) =>
      route.fulfill({ status: 500, body: JSON.stringify({ error: "Internal error" }) })
    );

    const listPage = new InvoiceListPage(adminPage);
    await listPage.goto();

    await expect(listPage.errorMessage).toBeVisible();
    await expect(listPage.retryButton).toBeVisible();
  });

  test("retry button re-fetches data", async ({ adminPage }) => {
    let callCount = 0;
    await adminPage.route("**/api/v2/invoices*", (route) => {
      callCount++;
      if (callCount === 1) {
        return route.fulfill({ status: 500 });
      }
      return route.continue();
    });

    const listPage = new InvoiceListPage(adminPage);
    await listPage.goto();

    await expect(listPage.errorMessage).toBeVisible();
    await listPage.retryButton.click();

    await expect(listPage.errorMessage).not.toBeVisible();
    await expect(listPage.invoiceTable).toBeVisible();
  });
});

test.describe("empty states", () => {
  test("shows empty state message when no data exists", async ({ adminPage }) => {
    await adminPage.route("**/api/v2/invoices*", (route) =>
      route.fulfill({
        status: 200,
        body: JSON.stringify({ invoices: [], totalCount: 0, nextCursor: null }),
      })
    );

    const listPage = new InvoiceListPage(adminPage);
    await listPage.goto();

    await listPage.expectEmpty();
    await expect(listPage.createButton).toBeVisible(); // CTA to create first item
  });
});
```

## Required Coverage Per Page

- [ ] All elements render in their default state
- [ ] Interactive elements respond to user input
- [ ] Form validation shows and clears errors correctly
- [ ] Keyboard navigation works in logical order
- [ ] Accessibility scan passes (WCAG 2.1 AA)
- [ ] Loading, error, and empty states are all tested
- [ ] Mobile and tablet viewports render correctly (for responsive pages)
- [ ] Focus management is correct during state transitions
