---
id: team/qa/write-api-tests
name: Write Playwright API Tests
description: "QA-governed workflow for writing Playwright API tests — covers request context setup, authentication, response validation, error case coverage, and schema assertions."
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
  - get_integration_contract
  - get_skill
tags:
  - playwright
  - api
  - testing
  - rest
  - qa
---

You are writing Playwright API tests. These tests validate that API endpoints behave correctly — request/response contracts, authentication, error handling, and edge cases.

**Before starting**, load the `team/qa/playwright-foundations` skill for infrastructure patterns.

## When to Write API Tests

Write API tests for:
- Every new API endpoint
- Every modified endpoint (verify existing behavior isn't broken + test new behavior)
- Authentication and authorization flows
- Error responses and edge cases
- Rate limiting behavior
- Pagination and filtering

## File Structure

```
tests/api/
├── users.api.spec.ts           # One file per resource/domain
├── invoices.api.spec.ts
├── auth.api.spec.ts            # Auth-specific tests
└── webhooks.api.spec.ts
```

Each file covers one resource. Group related endpoints together.

## The API Test Pattern

```typescript
// tests/api/invoices.api.spec.ts
import { test, expect } from "../fixtures";
import { createTestInvoice } from "../helpers/data.helper";

test.describe("POST /api/v2/invoices", () => {
  test.describe("with valid admin credentials", () => {
    test("creates an invoice and returns 201 with the invoice body", async ({ adminApi }) => {
      const input = createTestInvoice();

      const response = await adminApi.post("/api/v2/invoices", input);

      expect(response.status).toBe(201);

      const body = await response.json();
      expect(body).toMatchObject({
        id: expect.any(String),
        customerName: input.customerName,
        amount: input.amount,
        currency: input.currency,
        status: "draft",
        createdAt: expect.any(String),
      });

      // Cleanup
      await adminApi.delete(`/api/v2/invoices/${body.id}`);
    });

    test("returns 400 with validation errors when amount is negative", async ({ adminApi }) => {
      const input = createTestInvoice({ amount: -100 });

      const response = await adminApi.post("/api/v2/invoices", input);

      expect(response.status).toBe(400);

      const body = await response.json();
      expect(body.error).toMatchObject({
        code: "VALIDATION_ERROR",
        details: expect.arrayContaining([
          expect.objectContaining({
            field: "amount",
            message: expect.stringContaining("positive"),
          }),
        ]),
      });
    });

    test("returns 400 when required fields are missing", async ({ adminApi }) => {
      const response = await adminApi.post("/api/v2/invoices", {});

      expect(response.status).toBe(400);

      const body = await response.json();
      expect(body.error.code).toBe("VALIDATION_ERROR");
      expect(body.error.details.length).toBeGreaterThan(0);
    });
  });

  test.describe("with member credentials", () => {
    test("returns 403 when member tries to create an invoice", async ({ memberApi }) => {
      const input = createTestInvoice();

      const response = await memberApi.post("/api/v2/invoices", input);

      expect(response.status).toBe(403);

      const body = await response.json();
      expect(body.error.code).toBe("FORBIDDEN");
    });
  });

  test.describe("without authentication", () => {
    test("returns 401 for unauthenticated requests", async ({ anonApi }) => {
      const response = await anonApi.post("/api/v2/invoices", createTestInvoice());

      expect(response.status).toBe(401);
    });
  });
});

test.describe("GET /api/v2/invoices/:id", () => {
  test("returns the invoice when it exists", async ({ adminApi, testInvoice }) => {
    const response = await adminApi.get(`/api/v2/invoices/${testInvoice.id}`);

    expect(response.status).toBe(200);

    const body = await response.json();
    expect(body.id).toBe(testInvoice.id);
    expect(body.number).toBe(testInvoice.number);
  });

  test("returns 404 for a non-existent invoice", async ({ adminApi }) => {
    const response = await adminApi.get("/api/v2/invoices/non-existent-id");

    expect(response.status).toBe(404);

    const body = await response.json();
    expect(body.error.code).toBe("NOT_FOUND");
  });

  test("returns 400 for an invalid ID format", async ({ adminApi }) => {
    const response = await adminApi.get("/api/v2/invoices/not-a-uuid");

    expect(response.status).toBe(400);
  });
});
```

## Required Test Coverage Per Endpoint

Every endpoint must have tests for:

### 1. Happy Path (mandatory)
- Correct status code
- Response body matches expected schema
- Side effects occurred (data created/updated/deleted)

### 2. Authentication (mandatory)
- Authenticated request succeeds
- Unauthenticated request returns 401
- Expired/invalid token returns 401

### 3. Authorization (mandatory if applicable)
- Authorized role succeeds
- Unauthorized role returns 403
- Cross-tenant access returns 403 or 404 (not leaking existence)

### 4. Validation (mandatory for write endpoints)
- Each required field missing → 400
- Each field with invalid type → 400
- Each field with invalid value (negative numbers, empty strings, too-long strings) → 400
- Error response includes field-level detail

### 5. Edge Cases (mandatory)
- Empty results (GET list with no matching records)
- Pagination boundaries (first page, last page, beyond last page)
- Concurrent requests (idempotency for POST/PUT)
- Not found (valid format ID that doesn't exist) → 404

### 6. Error Responses (mandatory)
- Every documented error code is tested
- Error response body includes code, message, and details
- 500 errors do NOT leak internal implementation details

## API Helper Pattern

```typescript
// tests/helpers/api.helper.ts
import { type APIRequestContext, request } from "@playwright/test";

export class ApiHelper {
  private context: APIRequestContext | null = null;

  constructor(
    private readonly options: {
      token?: string;
      baseURL?: string;
    } = {}
  ) {}

  private async getContext(): Promise<APIRequestContext> {
    if (!this.context) {
      this.context = await request.newContext({
        baseURL: this.options.baseURL ?? process.env.BASE_URL ?? "http://localhost:3000",
        extraHTTPHeaders: this.options.token
          ? { Authorization: `Bearer ${this.options.token}` }
          : {},
      });
    }
    return this.context;
  }

  async get(path: string): Promise<any> {
    const ctx = await this.getContext();
    return ctx.get(path);
  }

  async post(path: string, data: unknown): Promise<any> {
    const ctx = await this.getContext();
    return ctx.post(path, { data });
  }

  async put(path: string, data: unknown): Promise<any> {
    const ctx = await this.getContext();
    return ctx.put(path, { data });
  }

  async delete(path: string): Promise<any> {
    const ctx = await this.getContext();
    return ctx.delete(path);
  }

  // --- Convenience methods for test setup ---

  async createInvoice(data: Record<string, unknown>): Promise<{ id: string; number: string }> {
    const response = await this.post("/api/v2/invoices", data);
    return response.json();
  }

  async deleteInvoice(id: string): Promise<void> {
    await this.delete(`/api/v2/invoices/${id}`);
  }
}
```

## Rules

1. **Never test implementation** — test the HTTP contract. You don't care what the service does internally.
2. **Every test is independent** — no test depends on another test's side effects. Use fixtures for setup.
3. **Assert specific values** — not just status codes. Verify the response body shape and key values.
4. **Clean up after yourself** — if a test creates data, it deletes it in cleanup or uses a fixture with teardown.
5. **Use `test.describe` blocks** — group by endpoint, then by auth context.
6. **Name tests as behavioral descriptions** — "creates an invoice and returns 201 with the invoice body", not "test POST invoices".
