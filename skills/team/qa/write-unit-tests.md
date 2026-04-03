---
id: team/qa/write-unit-tests
name: Write Unit Tests
description: "Standards for writing unit tests with Vitest — covers test structure, meaningful assertions, mocking strategy, edge case coverage, and the relationship between unit tests and Playwright tests."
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
  - get_governance_rules
tags:
  - unit-tests
  - vitest
  - testing
  - qa
---

You are writing unit tests. Unit tests verify that individual functions, classes, and modules behave correctly in isolation. They are the foundation of the test pyramid — fast, focused, and exhaustive.

## Where Unit Tests Fit

```
              ╱╲
             ╱  ╲         UI Tests (Playwright)
            ╱────╲        Fewer, slower, cross-browser
           ╱      ╲
          ╱────────╲      Integration Tests (Playwright)
         ╱          ╲     Multi-step user journeys
        ╱────────────╲
       ╱              ╲   API Tests (Playwright)
      ╱────────────────╲  Endpoint contracts, auth, errors
     ╱                  ╲
    ╱────────────────────╲ Unit Tests (Vitest)
   ╱                      ╲ Fast, exhaustive, every edge case
  ╱────────────────────────╲
```

**Unit tests** cover everything that doesn't need a running server: business logic, data transformations, validation, utility functions, and error handling. **Playwright tests** cover everything that does need a running system: HTTP contracts, browser rendering, and user workflows.

A developer writing a new feature should produce both: unit tests for the logic and Playwright tests for the integration.

## Test File Structure

```
src/
├── services/
│   ├── billing/
│   │   ├── calculate-invoice.ts
│   │   └── calculate-invoice.test.ts    # Co-located with source
│   └── ...
├── domain/
│   ├── money.ts
│   └── money.test.ts
└── utils/
    ├── format-currency.ts
    └── format-currency.test.ts
```

Tests are co-located with their source files (`*.test.ts`), not in a separate `__tests__` directory. This makes it obvious which files have tests and which don't.

## The Unit Test Pattern

```typescript
// src/services/billing/calculate-invoice.test.ts
import { describe, it, expect, vi } from "vitest";
import { calculateInvoice } from "./calculate-invoice";
import { Money } from "../../domain/money";
import { InvoiceCalculationError } from "../../domain/errors";

describe("calculateInvoice", () => {
  describe("with valid line items", () => {
    it("sums line items correctly", () => {
      const result = calculateInvoice({
        lineItems: [
          { description: "Service A", quantity: 2, unitPrice: Money.fromCents(5000) },
          { description: "Service B", quantity: 1, unitPrice: Money.fromCents(7500) },
        ],
        taxRate: 0,
        discount: Money.zero(),
      });

      expect(result.subtotal.cents).toBe(17500);  // (2 * $50) + (1 * $75)
      expect(result.total.cents).toBe(17500);
    });

    it("applies tax after subtotal", () => {
      const result = calculateInvoice({
        lineItems: [
          { description: "Service", quantity: 1, unitPrice: Money.fromCents(10000) },
        ],
        taxRate: 0.1,  // 10%
        discount: Money.zero(),
      });

      expect(result.subtotal.cents).toBe(10000);
      expect(result.tax.cents).toBe(1000);
      expect(result.total.cents).toBe(11000);
    });

    it("applies discount before tax", () => {
      const result = calculateInvoice({
        lineItems: [
          { description: "Service", quantity: 1, unitPrice: Money.fromCents(10000) },
        ],
        taxRate: 0.1,
        discount: Money.fromCents(2000),  // $20 off
      });

      // Subtotal: $100, Discount: $20, Taxable: $80, Tax: $8, Total: $88
      expect(result.subtotal.cents).toBe(10000);
      expect(result.discount.cents).toBe(2000);
      expect(result.tax.cents).toBe(800);
      expect(result.total.cents).toBe(8800);
    });
  });

  describe("edge cases", () => {
    it("returns zero total for empty line items", () => {
      const result = calculateInvoice({
        lineItems: [],
        taxRate: 0,
        discount: Money.zero(),
      });

      expect(result.total.cents).toBe(0);
    });

    it("caps discount at subtotal (never produces negative total)", () => {
      const result = calculateInvoice({
        lineItems: [
          { description: "Service", quantity: 1, unitPrice: Money.fromCents(5000) },
        ],
        taxRate: 0,
        discount: Money.fromCents(10000),  // Discount > subtotal
      });

      expect(result.total.cents).toBe(0);  // Capped, not negative
    });

    it("handles fractional cents by rounding to nearest cent", () => {
      // 3 items at $33.33 each = $99.99, not $100.00
      const result = calculateInvoice({
        lineItems: [
          { description: "Service", quantity: 3, unitPrice: Money.fromCents(3333) },
        ],
        taxRate: 0,
        discount: Money.zero(),
      });

      expect(result.total.cents).toBe(9999);
    });
  });

  describe("error handling", () => {
    it("throws InvoiceCalculationError for negative quantities", () => {
      expect(() =>
        calculateInvoice({
          lineItems: [
            { description: "Service", quantity: -1, unitPrice: Money.fromCents(5000) },
          ],
          taxRate: 0,
          discount: Money.zero(),
        })
      ).toThrow(InvoiceCalculationError);
    });

    it("throws InvoiceCalculationError for negative tax rate", () => {
      expect(() =>
        calculateInvoice({
          lineItems: [
            { description: "Service", quantity: 1, unitPrice: Money.fromCents(5000) },
          ],
          taxRate: -0.1,
          discount: Money.zero(),
        })
      ).toThrow(InvoiceCalculationError);
    });

    it("includes context in the error message", () => {
      expect(() =>
        calculateInvoice({
          lineItems: [
            { description: "Service", quantity: -1, unitPrice: Money.fromCents(5000) },
          ],
          taxRate: 0,
          discount: Money.zero(),
        })
      ).toThrow(/quantity.*negative/i);
    });
  });
});
```

## Mocking Strategy

Mock only what you must — and follow these rules strictly:

### What to Mock
- **External services** — HTTP clients, Stripe, email providers
- **Database repositories** — when testing service logic, mock the repository interface
- **System clock** — `vi.useFakeTimers()` when behavior depends on current time
- **Environment variables** — `vi.stubEnv()` for config-dependent behavior

### What NOT to Mock
- **Internal modules** — if your service calls a utility function, don't mock the utility. Test them together.
- **Domain objects** — Money, Errors, Value Objects are cheap and deterministic. Use real ones.
- **The thing you're testing** — if you're mocking most of the module under test, your test is worthless.

```typescript
// GOOD: mock the boundary (repository)
const mockRepo = {
  getById: vi.fn().mockResolvedValue(testInvoice),
  save: vi.fn().mockResolvedValue(undefined),
};
const service = new InvoiceService(mockRepo);
const result = await service.updateInvoice("id-123", { amount: Money.fromCents(5000) });
expect(mockRepo.save).toHaveBeenCalledWith(expect.objectContaining({ amount: { cents: 5000 } }));

// BAD: mocking internal domain logic
vi.mock("../../domain/money"); // Don't do this — Money is cheap and deterministic
```

### Verifying Mock Interactions

```typescript
// Verify the function was called with specific arguments
expect(mockRepo.save).toHaveBeenCalledWith(
  expect.objectContaining({
    id: "id-123",
    status: "updated",
  })
);

// Verify call count
expect(mockRepo.save).toHaveBeenCalledTimes(1);

// Verify NOT called (important for conditional paths)
expect(mockEmailService.send).not.toHaveBeenCalled();
```

## Test Quality Checklist

Every unit test should satisfy:

- [ ] **Tests behavior, not implementation** — could you refactor the internals without breaking the test?
- [ ] **One logical assertion per test** — multiple `expect()` calls are fine if they verify one behavior
- [ ] **Descriptive name** — reads as a sentence: "sums line items correctly", "throws when quantity is negative"
- [ ] **No conditional logic in tests** — no `if`, `switch`, `for` in test code. If you need variations, write separate tests.
- [ ] **Specific assertions** — `toBe(17500)`, not `toBeTruthy()` or `toBeGreaterThan(0)`
- [ ] **Tests error paths** — not just happy paths. Every `throw` in the code has a test that triggers it.
- [ ] **Tests edge cases** — empty inputs, zero values, boundary values, null/undefined
- [ ] **Independent** — no test depends on another test running first
- [ ] **Fast** — unit tests should complete in milliseconds. If a test takes seconds, something's wrong.

## Relationship to Playwright Tests

Unit tests and Playwright tests are complementary. Here's how to split coverage:

| Test This With Unit Tests | Test This With Playwright |
|--------------------------|--------------------------|
| Invoice calculation logic | Creating an invoice via the API endpoint |
| Validation rules | Validation error responses from the endpoint |
| Money arithmetic | Money displayed correctly in the UI |
| Error type construction | Error responses have correct HTTP status and body |
| Data transformation functions | Data transformation results visible in the UI |
| Service method with mocked repo | Full request → service → repo → DB flow |

**Rule of thumb:** If it needs a running server or browser, use Playwright. If it's pure logic, use unit tests.
