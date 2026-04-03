---
id: testing/meaningful-tests
name: Meaningful Test Assertions
scope: testing
severity: warning
overridable: true
badExample: |
  it("should work", () => {
    const result = calculate(10, 20);
    expect(result).toBeTruthy();
  });
goodExample: |
  it("returns the sum when both arguments are positive", () => {
    const result = calculate(10, 20);
    expect(result).toBe(30);
  });

  it("throws RangeError when either argument is negative", () => {
    expect(() => calculate(-1, 20)).toThrow(RangeError);
  });
---

Tests must verify specific behavior, not just that code doesn't crash:
- Assert specific values, not just truthiness
- Test edge cases and error paths, not only the happy path
- Use descriptive test names that explain the expected behavior
- One logical assertion per test (multiple `expect` calls are fine if they verify one behavior)
- Never test implementation details (private methods, internal state) — test the public interface
- Avoid snapshot tests for logic-heavy code (they test nothing and update to pass)
