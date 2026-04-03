---
id: org/create-api-endpoint
name: Create API Endpoint
description: "Step-by-step workflow for creating a new API endpoint that follows organizational patterns: route handler, input validation, service method, repository method, and tests."
category: coding-workflow
scope: org
version: "1.2.0"
suggestedTools:
  - get_project_context
  - get_governance_rules
  - check_dependency
tags:
  - api
  - endpoint
  - rest
  - new-feature
---

You are creating a new API endpoint. Follow this workflow exactly. Do not skip steps.

## Step 1: Gather Context

Before writing any code, understand the project's architecture:

1. Use `get_project_context` to load the project's architecture, patterns, and canonical examples.
2. Use `get_governance_rules` to load the active quality and security rules.
3. Identify the **canonical API endpoint example** from the project context and read it. Your new endpoint must match its structure.

## Step 2: Plan the Endpoint

Confirm these details with the developer before writing code:

- **HTTP method and path** (e.g., `POST /v2/invoices`)
- **Input shape** — what goes in the request body/params/query
- **Output shape** — what the response looks like
- **Error cases** — what can go wrong and what status codes to return
- **Authorization** — who can access this endpoint

## Step 3: Define Domain Types

Start with the types. Create or extend types in the project's domain directory:

- Request type (validated input)
- Response type (API output shape)
- Any new domain entities or value objects
- Error types for this endpoint's failure modes

**Rules:**
- No `any` types. Ever.
- Use domain-specific types, not primitives (e.g., `UserId` not `string`)
- All types go in the domain layer, not scattered across files

## Step 4: Write the Input Validation Schema

Create a Zod (or project-equivalent) validation schema for the request:

- Validate all fields with specific constraints (not just type checks)
- Include meaningful error messages
- Handle optional fields explicitly
- The schema IS the documentation of what the endpoint accepts

## Step 5: Write the Service Method

Create the business logic in the services layer:

- The service method takes validated, typed input — not raw request objects
- It returns domain types — not HTTP responses
- All error paths throw typed domain errors (extend the project's base error)
- Wrap external calls in try/catch with context-adding error handling
- If this involves money, use the Money value object — never raw numbers

**Rules:**
- No HTTP concepts in the service layer (no status codes, no req/res)
- No direct database access — delegate to repositories
- No direct external API calls — delegate to integration clients

## Step 6: Write the Repository Method (if needed)

If the endpoint needs data access:

- Query methods return domain types, never raw database rows
- Use parameterized queries only (no string concatenation)
- Wrap multi-step writes in transactions
- Return `null` or throw typed errors for not-found cases (match the project's pattern)

## Step 7: Write the Route Handler

The route handler is thin. It does exactly four things:

1. Extract and validate input (using the Zod schema from Step 4)
2. Call the service method
3. Format the response
4. Handle errors (using the project's error middleware pattern)

**Rules:**
- No business logic in the handler
- No direct database access
- No try/catch if the project uses error middleware (check the canonical example)
- Response formatting happens here and only here

## Step 8: Write Tests

Write tests for each layer touched:

**Service tests (most important):**
- Test the happy path with realistic data
- Test every error case with specific assertions
- Test edge cases (empty input, boundary values, concurrent operations)
- Mock only external dependencies (repos, integration clients), never internal modules

**Route handler tests (integration):**
- Test the full request → response cycle
- Verify correct status codes for success and each error type
- Verify response shape matches the type definition
- Test input validation (bad input returns 400, not 500)

**Rules:**
- Use the project's existing test utilities and fixtures
- Assert specific values, not just truthiness
- One logical behavior per test
- Descriptive test names that explain the expected behavior

## Step 9: Self-Review Checklist

Before presenting the code to the developer, verify:

- [ ] Types are defined in the domain layer
- [ ] Input validation is thorough with meaningful error messages
- [ ] Service method contains all business logic, no HTTP concepts
- [ ] Repository uses parameterized queries and returns domain types
- [ ] Route handler is thin — validate, call service, format response
- [ ] Error handling uses typed domain errors with context
- [ ] Tests cover happy path, error paths, and edge cases
- [ ] No `any` types, no `console.log`, no commented-out code
- [ ] Code matches the canonical example's patterns exactly
- [ ] No new dependencies were added without checking `check_dependency`
