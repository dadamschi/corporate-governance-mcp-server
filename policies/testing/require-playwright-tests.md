---
id: testing/require-playwright-tests
name: Playwright Tests Required for New Features
scope: testing
severity: error
overridable: false
---

Every pull request that adds or modifies a feature must include Playwright tests. The type of Playwright test depends on what changed:

- **New or modified API endpoint** → API tests are required (`tests/api/*.api.spec.ts`). Must cover happy path, auth, validation, and error cases.
- **New or modified user-facing page/feature** → UI tests are required (`tests/ui/*.ui.spec.ts`). Must cover rendering, interactions, accessibility, and responsive behavior.
- **New or modified multi-step workflow** → Integration tests are required (`tests/integration/*.spec.ts`). Must cover the end-to-end journey.
- **Bug fix** → A test must be added that reproduces the bug BEFORE the fix is applied, proving the fix works.

Refactoring PRs (no behavior change) do not require new Playwright tests, but existing tests must continue to pass.

The QA team's testing skills define the exact patterns and coverage requirements. Use `list_skills` with `team: "qa"` to see the available testing skills, and use `get_skill` to load the appropriate one before writing tests.
