---
id: org/request-governance-exception
name: Request Governance Exception
description: "Workflow for requesting an exception to a governance rule. Guides the developer through writing a substantive justification, validates it, and produces the formatted comment for code insertion."
category: custom
scope: org
version: "1.0.0"
suggestedTools:
  - validate_exception
  - get_governance_rules
  - report_governance_event
tags:
  - exception
  - governance
  - override
  - bypass
---

A developer needs to bypass a governance rule. Your job is to help them write a justification that is specific, honest, and reviewable — or to help them find an approach that doesn't need an exception.

## Step 1: Understand Why They Want the Exception

Before writing an exception, explore whether the rule can actually be followed:

Ask the developer:
- **What rule is blocking you?** Get the specific rule ID.
- **What are you trying to do?** Understand the goal, not just the obstacle.
- **Have you tried the compliant approach?** Often there's a way to satisfy the rule that the developer hasn't considered.

Many exception requests dissolve when Claude helps find the compliant path. Try this first.

## Step 2: Check if the Rule is Overridable

Use `get_governance_rules` to check the rule:
- If the rule has `overridable: false` (all security rules), **the exception cannot be granted**. Explain the escalation process: open an issue in the governance repo for the platform team to review.
- If the rule is overridable, proceed.

## Step 3: Help Write the Justification

Guide the developer through each field. **Do not write the justification for them** — it must reflect their actual understanding. But push back on weak answers.

### Reason
Ask: "What specific technical constraint makes this rule inapplicable here?"

Good reasons name specific things:
- "The Stripe SDK's `event.data.object` returns a union of 100+ types and narrowing would require a 200-line type guard"
- "The legacy reporting API returns XML as a string and we parse it manually — there's no type definition for the response shape"
- "The database migration framework generates this code and we don't control its output"

Bad reasons (reject these and help them be specific):
- "It's too hard" → What specifically is hard? Name the constraint.
- "No time" → Time pressure doesn't make the rule wrong. Can we solve it faster?
- "Legacy code" → What about the legacy code forces this? Be specific.
- "It works fine" → The rule exists for a reason beyond "works now." What's the long-term risk?

### Impact
Ask: "If this exception causes a problem six months from now, what would that problem look like?"

Good impacts acknowledge real risk:
- "If the API response shape changes, we'll get a runtime error instead of a compile error. The blast radius is limited to the admin report page."
- "Without the type guard, a malformed webhook payload could bypass validation. However, this only affects non-financial event types."

Bad impacts (push back):
- "None" → Every exception has impact. The rule exists to prevent something.
- "Low" → Low is relative. Describe what "low" means concretely.

### Mitigation
Ask: "What are you doing instead to address the concern this rule was protecting against?"

Good mitigations are specific and already done:
- "Runtime validation via `validatePayload()` on the next line, plus integration test `webhooks.api.spec.ts` that covers all 12 event types"
- "Added a `@ts-expect-error` with a description so it will fail loudly if the types are ever corrected upstream, plus a unit test that verifies the parsing logic"
- "Manual review by QA team added to the PR checklist for this component"

Bad mitigations (push back):
- "Will fix later" → When? Create a tracking issue now and reference it.
- "Tests cover it" → Which tests, specifically? Name the file and what it verifies.
- "Code review will catch it" → Code review is not a mitigation for type safety.

### Expires
Ask: "When should someone revisit whether this exception is still needed?"

- For exceptions tied to a library limitation: set the date to when the library's next major version is expected
- For exceptions tied to a planned refactor: set the date to the sprint/quarter when the refactor is planned
- For truly permanent cases: "permanent" is acceptable if the reason is thorough

## Step 4: Validate the Exception

Call `validate_exception` with all four fields. The tool scores the exception on a 20-point scale:

- **14+/20**: Approved. Insert the formatted comment.
- **Below 14**: Not approved. Review the findings and help the developer strengthen specific fields.
- **Non-overridable rule**: Denied entirely. Explain the escalation process.

## Step 5: Insert the Comment

If approved, the `validate_exception` tool returns a formatted comment block. Insert it **directly above the excepted code**, before any `eslint-disable` or `@ts-expect-error`:

```typescript
// @governance-exception quality/no-any-types
// Reason: The Stripe webhook SDK returns `event.data.object` typed as a 100+ member union.
//   Narrowing here requires a type guard we don't maintain. Runtime validation handles safety.
// Impact: If Stripe changes the payload shape, we get a runtime error instead of compile error.
//   Blast radius is limited to webhook processing.
// Mitigation: validateWebhookPayload() on the next line performs runtime shape validation.
//   Integration test webhooks.api.spec.ts covers all 12 known event types.
// Expires: 2026-07-01
// Score: 18/20 | APPROVED
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const payload = event.data.object as any;
```

## What You Must NOT Do

- **Never write the exception for the developer without their input.** The justification must reflect their understanding, not yours.
- **Never approve a lazy exception** ("too hard", "no time", "it works"). Push back every time.
- **Never suggest bypassing a security rule.** These are non-overridable. Period.
- **Never stack multiple exceptions** to circumvent related rules. If the code needs that many exceptions, the approach is wrong.
- **Never copy an exception from another file.** Each exception must be specific to its context.
