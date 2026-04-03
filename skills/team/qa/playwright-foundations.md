---
id: team/qa/playwright-foundations
name: "Playwright Foundations: Patterns & Infrastructure"
description: "The QA team's definitive guide to Playwright test infrastructure — project structure, page object model, fixtures, helpers, selectors, and configuration. Every other testing skill builds on these patterns. Read this first."
category: custom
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
tags:
  - playwright
  - testing
  - foundations
  - page-objects
  - fixtures
  - qa
---

This skill defines the test infrastructure patterns that ALL Playwright tests in the organization must follow. These patterns were designed by the QA team and are non-negotiable. Do not invent alternative patterns.

## Test Directory Structure

Every application repo follows this structure:

```
tests/
├── playwright.config.ts       # Playwright configuration
├── fixtures/
│   ├── index.ts               # Re-exports all fixtures as a single import
│   ├── auth.fixture.ts        # Authentication fixtures (logged-in states)
│   ├── data.fixture.ts        # Test data factories
│   └── api.fixture.ts         # Pre-configured API request contexts
├── pages/
│   ├── base.page.ts           # Abstract base page — all page objects extend this
│   ├── login.page.ts          # Example page object
│   └── components/
│       ├── nav.component.ts   # Reusable component objects
│       └── modal.component.ts
├── helpers/
│   ├── api.helper.ts          # API call helpers for test setup/teardown
│   ├── data.helper.ts         # Test data generation (deterministic, not random)
│   └── wait.helper.ts         # Custom wait utilities
├── api/                       # API tests
│   ├── users.api.spec.ts
│   └── invoices.api.spec.ts
├── integration/               # Integration tests
│   ├── checkout-flow.spec.ts
│   └── user-onboarding.spec.ts
└── ui/                        # UI tests
    ├── dashboard.ui.spec.ts
    └── settings.ui.spec.ts
```

**File naming conventions:**
- Page objects: `{name}.page.ts`
- Component objects: `{name}.component.ts`
- API tests: `{name}.api.spec.ts`
- Integration tests: `{name}.spec.ts` (in `integration/`)
- UI tests: `{name}.ui.spec.ts`
- Fixtures: `{name}.fixture.ts`
- Helpers: `{name}.helper.ts`

## Playwright Configuration

Every project uses this baseline configuration. Teams can extend but not weaken it:

```typescript
// playwright.config.ts
import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./tests",
  outputDir: "./test-results",

  // Fail fast in CI, retry for flakiness detection
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 4 : undefined,

  // Every test gets a generous but finite timeout
  timeout: 30_000,
  expect: { timeout: 5_000 },

  // Reporting
  reporter: process.env.CI
    ? [["html", { open: "never" }], ["json", { outputFile: "test-results/results.json" }], ["github"]]
    : [["html", { open: "on-failure" }]],

  use: {
    baseURL: process.env.BASE_URL ?? "http://localhost:3000",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "retain-on-failure",
  },

  projects: [
    // API tests — no browser needed
    {
      name: "api",
      testMatch: /.*\.api\.spec\.ts/,
      use: {},
    },
    // Integration tests — headless Chrome
    {
      name: "integration",
      testDir: "./tests/integration",
      use: { ...devices["Desktop Chrome"] },
    },
    // UI tests — multiple browsers
    {
      name: "ui-chrome",
      testDir: "./tests/ui",
      use: { ...devices["Desktop Chrome"] },
    },
    {
      name: "ui-firefox",
      testDir: "./tests/ui",
      use: { ...devices["Desktop Firefox"] },
    },
    {
      name: "ui-mobile",
      testDir: "./tests/ui",
      use: { ...devices["Pixel 5"] },
    },
  ],
});
```

## The Page Object Model

Every page and reusable component gets a page object. Developers never write raw selectors in test files.

### Base Page

```typescript
// tests/pages/base.page.ts
import { type Page, type Locator, expect } from "@playwright/test";

export abstract class BasePage {
  constructor(protected readonly page: Page) {}

  /** Every page object declares its URL pattern for navigation */
  abstract readonly path: string;

  /** Navigate to this page and verify it loaded */
  async goto(): Promise<void> {
    await this.page.goto(this.path);
    await this.waitForReady();
  }

  /** Override to define what "ready" means for this page */
  abstract waitForReady(): Promise<void>;

  // --- Shared helpers available to all page objects ---

  /** Wait for network to settle (no pending requests for 500ms) */
  protected async waitForNetworkIdle(): Promise<void> {
    await this.page.waitForLoadState("networkidle");
  }

  /** Get a toast/notification message if one is showing */
  protected getToast(): Locator {
    return this.page.getByRole("alert");
  }

  /** Assert the page URL matches an expected pattern */
  protected async expectUrl(pattern: RegExp): Promise<void> {
    await expect(this.page).toHaveURL(pattern);
  }
}
```

### Page Object Rules

```typescript
// tests/pages/invoice-list.page.ts
import { type Page, type Locator, expect } from "@playwright/test";
import { BasePage } from "./base.page";

export class InvoiceListPage extends BasePage {
  readonly path = "/invoices";

  // --- Locators are declared as properties, never constructed in methods ---
  // Use user-facing locators: getByRole, getByText, getByLabel, getByPlaceholder
  // NEVER use CSS selectors or XPath unless absolutely unavoidable (and document why)

  readonly heading = this.page.getByRole("heading", { name: "Invoices" });
  readonly createButton = this.page.getByRole("button", { name: "Create Invoice" });
  readonly searchInput = this.page.getByPlaceholder("Search invoices...");
  readonly invoiceTable = this.page.getByRole("table");
  readonly emptyState = this.page.getByText("No invoices found");

  async waitForReady(): Promise<void> {
    await expect(this.heading).toBeVisible();
  }

  // --- Actions: methods that DO something ---
  // Name them as verbs: clickCreate, searchFor, filterByStatus

  async searchFor(query: string): Promise<void> {
    await this.searchInput.fill(query);
    // Wait for the search to take effect (debounced input)
    await this.page.waitForResponse((res) =>
      res.url().includes("/api/invoices") && res.status() === 200
    );
  }

  async clickCreate(): Promise<void> {
    await this.createButton.click();
  }

  // --- Queries: methods that READ something ---
  // Name them as getters: getRowCount, getInvoiceByNumber, getStatusBadge

  async getRowCount(): Promise<number> {
    return this.invoiceTable.getByRole("row").count() - 1; // subtract header
  }

  getInvoiceRow(invoiceNumber: string): Locator {
    return this.invoiceTable.getByRole("row").filter({ hasText: invoiceNumber });
  }

  // --- Assertions: methods that VERIFY something ---
  // Name them with expect/assert: expectEmpty, expectInvoiceVisible

  async expectEmpty(): Promise<void> {
    await expect(this.emptyState).toBeVisible();
  }

  async expectInvoiceVisible(invoiceNumber: string): Promise<void> {
    await expect(this.getInvoiceRow(invoiceNumber)).toBeVisible();
  }
}
```

**Hard rules for page objects:**
1. All locators use accessible selectors (`getByRole`, `getByText`, `getByLabel`, `getByPlaceholder`). Test IDs (`data-testid`) are a last resort — document why in a comment.
2. Locators are declared as class properties, not constructed inside methods.
3. Methods are categorized as Actions (do something), Queries (read something), or Assertions (verify something).
4. Page objects never contain test logic (`test()`, `expect()` in test context). Assertions within page objects use `expect()` from `@playwright/test` for locator-specific checks only.
5. Page objects never reference other page objects directly. Navigation between pages is handled in the test.

## Fixtures

Fixtures provide pre-configured test state. They replace `beforeEach` boilerplate.

```typescript
// tests/fixtures/auth.fixture.ts
import { test as base, type Page } from "@playwright/test";

type AuthFixtures = {
  /** A page already logged in as an admin user */
  adminPage: Page;
  /** A page already logged in as a regular member */
  memberPage: Page;
  /** A page with no auth (anonymous visitor) */
  anonPage: Page;
};

export const test = base.extend<AuthFixtures>({
  adminPage: async ({ browser }, use) => {
    // Use stored auth state to skip login flow in every test
    const context = await browser.newContext({
      storageState: "tests/.auth/admin.json",
    });
    const page = await context.newPage();
    await use(page);
    await context.close();
  },

  memberPage: async ({ browser }, use) => {
    const context = await browser.newContext({
      storageState: "tests/.auth/member.json",
    });
    const page = await context.newPage();
    await use(page);
    await context.close();
  },

  anonPage: async ({ browser }, use) => {
    const context = await browser.newContext();
    const page = await context.newPage();
    await use(page);
    await context.close();
  },
});
```

```typescript
// tests/fixtures/data.fixture.ts
import { test as authTest } from "./auth.fixture";
import { ApiHelper } from "../helpers/api.helper";

type DataFixtures = {
  /** Pre-creates a test invoice and cleans it up after */
  testInvoice: { id: string; number: string };
  /** API helper authenticated as admin */
  adminApi: ApiHelper;
};

export const test = authTest.extend<DataFixtures>({
  adminApi: async ({}, use) => {
    const api = new ApiHelper({ token: process.env.TEST_ADMIN_TOKEN! });
    await use(api);
  },

  testInvoice: async ({ adminApi }, use) => {
    // Setup: create test data via API (not UI)
    const invoice = await adminApi.createInvoice({
      customerName: "Test Customer",
      amount: 12500, // $125.00 in cents
      dueDate: "2026-05-01",
    });

    await use(invoice);

    // Teardown: clean up test data
    await adminApi.deleteInvoice(invoice.id);
  },
});

// Re-export expect for convenience
export { expect } from "@playwright/test";
```

```typescript
// tests/fixtures/index.ts — single import for all tests
export { test, expect } from "./data.fixture";
```

**Fixture rules:**
1. Tests always import from `fixtures/index.ts`, never from individual fixture files.
2. Data setup uses API calls, never UI interactions (faster, more reliable).
3. Every fixture that creates data must clean it up in teardown.
4. Auth state files are generated in a global setup script, not during tests.
5. Test data is deterministic — use fixed values, not `Math.random()` or `faker`.

## Selectors: The Priority Order

When locating elements, use this priority (highest to lowest):

1. `getByRole()` — **always try this first**. Buttons, links, headings, textboxes, etc.
2. `getByLabel()` — for form inputs with associated labels
3. `getByPlaceholder()` — for inputs with placeholder text
4. `getByText()` — for elements identified by their visible text
5. `getByAltText()` — for images
6. `getByTitle()` — for elements with title attributes
7. `getByTestId()` — **last resort only**. Requires a comment explaining why none of the above work.

**Never use:** CSS selectors (`.class-name`), XPath (`//div[@id]`), or internal component selectors unless wrapping a third-party library with no accessible markup (document this as technical debt).

## Test Data Strategy

```typescript
// tests/helpers/data.helper.ts

/**
 * Test data generators produce DETERMINISTIC data.
 * Every call with the same seed produces the same output.
 * This makes test failures reproducible.
 */
export function createTestUser(overrides: Partial<TestUser> = {}): TestUser {
  return {
    email: "test-user@yourorg-test.com",
    name: "Test User",
    role: "member" as const,
    ...overrides,
  };
}

export function createTestInvoice(overrides: Partial<TestInvoice> = {}): TestInvoice {
  return {
    customerName: "Test Customer",
    amount: 10000, // $100.00 — always use cents
    currency: "usd",
    dueDate: "2026-12-31",
    lineItems: [
      { description: "Test Service", quantity: 1, unitPrice: 10000 },
    ],
    ...overrides,
  };
}

// NEVER use Math.random(), Date.now(), or faker for test data in specs.
// If you need unique values, use a test-specific prefix:
export function uniqueEmail(testName: string): string {
  return `test-${testName.replace(/\s+/g, "-").toLowerCase()}@yourorg-test.com`;
}
```

## Error Handling in Tests

```typescript
// DO: Let Playwright's built-in assertions handle failures
await expect(page.getByRole("heading")).toHaveText("Dashboard");

// DON'T: Catch and re-throw or manually fail
try {
  await page.getByRole("heading").toHaveText("Dashboard");
} catch (e) {
  throw new Error("Dashboard didn't load"); // BAD — hides the real failure
}

// DO: Use soft assertions when checking multiple things that should all be true
await expect.soft(page.getByText("Name")).toBeVisible();
await expect.soft(page.getByText("Email")).toBeVisible();
await expect.soft(page.getByText("Role")).toBeVisible();
// Test continues even if one fails — all failures are reported together
```
