---
id: testing/unit-test-coverage
name: Unit Test Coverage Requirements
scope: testing
severity: error
overridable: true
---

All new or modified code must maintain or improve test coverage:

**Service layer** — 90% line coverage on new/modified files. Services contain business logic and must be exhaustively tested.

**Domain layer** — 95% line coverage. Domain types, value objects, and error classes must be fully tested. These are the foundation everything else builds on.

**Utility functions** — 95% line coverage. Pure functions are the easiest code to test. No excuse for gaps.

**Route handlers** — 70% line coverage. Handlers are thin and primarily tested via Playwright API tests, but basic validation and error path tests are still expected.

**Repositories** — Not unit-tested directly. Repositories are tested via integration tests with a real database.

Coverage is measured on CHANGED files in the PR, not the entire codebase. The CI gate compares coverage on the PR diff to these thresholds.
