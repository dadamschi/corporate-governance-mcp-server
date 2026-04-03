---
id: security/no-disabled-lint-rules
name: No Disabling Lint or Type Safety Rules
scope: security
severity: error
overridable: false
badExample: |
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const data: any = response.body;
  // @ts-ignore
  return unsafeOperation();
goodExample: |
  // If you genuinely need a type escape hatch, use unknown and narrow:
  const data: unknown = response.body;
  if (isValidResponse(data)) {
    return data.result;
  }
---

Do not use `eslint-disable`, `@ts-ignore`, or `@ts-expect-error` to suppress errors without a code-review-worthy justification comment explaining exactly why the suppression is necessary and what the risk is. Blanket suppression of type safety or lint rules undermines the entire governance system.

If a lint rule is wrong for a specific case, the correct response is either to refactor the code so the rule passes, or to document the exception with a detailed comment and flag it for review.
