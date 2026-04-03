---
id: governance/exception-standards
name: Governance Exception Standards
scope: quality
severity: error
overridable: false
badExample: |
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const data: any = response.body;

  // @governance-exception quality/no-any-types
  // Reason: too hard
  // Impact: none
  // Mitigation: n/a
goodExample: |
  // @governance-exception quality/no-any-types
  // Reason: The Stripe webhook SDK returns `event.data.object` typed as `Stripe.Event.Data.Object`
  //   which is a union of 100+ types. Narrowing here would require a 200-line type guard that
  //   adds complexity without safety — we validate the shape at runtime in the next line.
  // Impact: If Stripe changes the webhook payload shape, the type system won't catch it at compile
  //   time. A malformed payload would fail at runtime validation instead.
  // Mitigation: Runtime validation via validateWebhookPayload() on the next line throws a typed
  //   WebhookValidationError with the specific field that failed. Integration test in
  //   tests/api/webhooks.api.spec.ts covers all known event types.
  // Expires: 2026-07-01
  // Score: 18/20 | APPROVED
  const payload = event.data.object as any;
  const validated = validateWebhookPayload(payload);
---

When a governance rule must be excepted, the exception must be documented with a structured comment that passes quality validation. This comment is the developer's contract with the code reviewer: it explains why the rule doesn't apply, what risk that creates, and what's being done about it.

## Exception Format

Every governance exception uses this exact format directly above the excepted code:

```
// @governance-exception <rule-id>
// Reason: <why this rule cannot be followed in this specific case>
// Impact: <what risk this exception introduces>
// Mitigation: <what alternative safeguard is in place>
// Expires: <YYYY-MM-DD or "permanent">
// Score: <N/20 | APPROVED or PENDING REVIEW>
```

## Validation Requirements

Exceptions are validated by the `validate_exception` tool in the governance MCP server. The validator scores each field and the exception must reach a minimum score to be approved.

**Reason** must:
- Describe a specific technical constraint (name the library, API, type-system limitation)
- Be at least 1-2 sentences of genuine explanation
- Not be a generic complaint about difficulty, time pressure, or complexity

**Impact** must:
- Acknowledge the actual risk, even if it's low
- Describe what could go wrong as a result of this exception
- Not dismiss the risk with "none" or "low"

**Mitigation** must:
- Describe a concrete action already taken (not an intention)
- Reference specific code, tests, or review processes that offset the risk
- Not defer to "will fix later" without a tracking issue

**Expires** must:
- Be a future date (YYYY-MM-DD) for temporary exceptions
- Be "permanent" only with a thorough justification in the Reason field

## What Is Not Allowed

- `eslint-disable` or `@ts-ignore` without a governance exception comment
- Exception comments that score below 14/20
- Exceptions on non-overridable rules (security rules cannot be excepted)
- Multiple exceptions stacked to bypass related rules simultaneously
- Copying an exception comment from another file without adapting it to the specific context

## The Process

1. Developer asks Claude (or decides) that a rule needs to be excepted
2. Claude calls `validate_exception` with the four required fields
3. If approved, Claude provides the formatted comment to insert
4. If not approved, Claude explains what needs to be improved
5. The exception comment lives in the code and is visible during code review
6. CI scans for exception comments and surfaces them in the PR summary
7. Expired exceptions are flagged in CI — they must be renewed or the code fixed
