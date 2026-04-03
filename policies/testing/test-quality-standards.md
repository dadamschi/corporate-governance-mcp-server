---
id: testing/test-quality-standards
name: Test Quality Standards
scope: testing
severity: error
overridable: true
badExample: |
  it("works", () => {
    const result = processOrder(order);
    expect(result).toBeTruthy();
  });

  it("should handle errors", () => {
    try {
      processOrder(null);
    } catch (e) {
      expect(e).toBeDefined();
    }
  });
goodExample: |
  it("calculates total with tax for domestic orders", () => {
    const result = processOrder({ items: [{ price: 1000, qty: 2 }], country: "US" });
    expect(result.total).toBe(2160); // 2000 + 8% tax
  });

  it("throws InvalidOrderError when order has no items", () => {
    expect(() => processOrder({ items: [], country: "US" }))
      .toThrow(InvalidOrderError);
  });
---

Tests must be meaningful. A test that exists but verifies nothing is worse than no test — it creates false confidence.

**Quality requirements enforced in CI:**

1. **No truthiness-only assertions.** `toBeTruthy()`, `toBeFalsy()`, `toBeDefined()` as the sole assertion in a test are not accepted. Assert specific values.

2. **No tests without assertions.** Every `it()` or `test()` block must contain at least one `expect()` call. Tests that only call functions without asserting results are not tests.

3. **No implementation testing.** Tests that break when you refactor without changing behavior are testing implementation, not behavior. Mock boundaries, not internals.

4. **Descriptive test names.** Test names must describe the expected behavior as a complete sentence: "returns the sum when both arguments are positive", not "test add" or "should work".

5. **Error path coverage.** For every function that can throw or return an error, at least one test must verify the error behavior with a specific assertion on the error type or message.

6. **No `test.skip` without a linked issue.** Skipped tests must include a comment referencing a tracking issue. Permanently skipped tests are dead code and must be removed.

7. **No snapshot tests for logic.** Snapshot tests are only permitted for visual/UI output (e.g., rendered component HTML). Never use snapshots to test function return values, API responses, or business logic.
