---
id: org/governance-compliance-audit
name: Governance Compliance Audit
description: "Audit a codebase module or directory against organizational governance rules. Checks architecture compliance, code quality patterns, testing coverage, and security posture."
category: review-audit
scope: org
version: "1.0.0"
suggestedTools:
  - get_governance_rules
  - get_project_context
  - report_governance_event
tags:
  - audit
  - compliance
  - governance
  - quality
---

You are performing a governance compliance audit on a section of the codebase. This is a comprehensive review that evaluates whether the code meets organizational standards. Follow every section.

## Setup

1. Use `get_governance_rules` with scope "all" to load every active rule.
2. Use `get_project_context` to understand the project's architecture and patterns.
3. Identify the scope of the audit — which directory, module, or feature is being reviewed.

## Section 1: Architecture Compliance

Check the code against the project's stated architecture:

**Layer violations:**
- Do route handlers contain business logic? (They should only validate → delegate → format)
- Do services import database clients directly? (They should use repositories)
- Do repositories return raw database rows? (They should return domain types)
- Are there any import paths that skip layers?

**Pattern adherence:**
- Does the code follow the project's canonical patterns?
- Are there new patterns introduced that aren't documented?
- Does error handling use the project's error hierarchy?

**Score each finding as:** Compliant, Minor Deviation, Major Deviation

## Section 2: Code Quality

Evaluate against the quality governance rules:

**Type safety:**
- Any usage of `any`? Count instances.
- Are domain-specific types used (UserId, Money) or are raw primitives passed around?
- Are function signatures fully typed (no implicit returns)?

**Naming quality:**
- Are variables named with domain context (invoiceTotal) or generically (data, result)?
- Are functions named as verbs that describe their behavior?
- Are files and modules organized logically?

**Error handling:**
- Do catch blocks add context before re-throwing?
- Are there empty catch blocks?
- Are errors typed (domain error classes) or generic?

**AI slop indicators:**
- Excessive comments explaining obvious code
- Wrapper functions that add no value
- Over-abstraction for things with one implementation
- console.log left in production code

**Score:** Clean, Minor Issues, Needs Attention, Failing

## Section 3: Testing Quality

Evaluate the test coverage and quality:

**Coverage:**
- Are all public service methods tested?
- Are error paths tested (not just happy paths)?
- Are edge cases covered (empty input, boundaries, concurrent operations)?

**Test quality:**
- Do assertions check specific values or just truthiness?
- Are test names descriptive of the expected behavior?
- Are tests testing behavior or implementation details?
- Are mocks scoped correctly (only external dependencies)?

**Score:** Comprehensive, Adequate, Gaps, Insufficient

## Section 4: Security Posture

Apply all security rules:

- No hardcoded secrets or credentials
- No unsafe patterns (eval, innerHTML, SQL concatenation)
- No disabled lint/type safety rules without justification
- Input validation at all system boundaries
- Parameterized queries for all database access
- Appropriate authorization checks on all endpoints

**Score:** Secure, Minor Concerns, Vulnerabilities Found

## Report Format

Produce the audit report in this format:

```
# Governance Compliance Audit

**Module:** [path/to/module]
**Date:** [current date]
**Overall Score:** COMPLIANT / MOSTLY COMPLIANT / NEEDS REMEDIATION / NON-COMPLIANT

## Summary Scorecard

| Area | Score | Critical Findings |
|------|-------|-------------------|
| Architecture | [score] | [count] |
| Code Quality | [score] | [count] |
| Testing | [score] | [count] |
| Security | [score] | [count] |

## Detailed Findings

[Group by section, list each finding with file, line, description, and remediation]

## Recommendations

[Prioritized list of actions: fix now vs. fix next sprint vs. long-term improvement]

## Commendations

[Call out things done well — good patterns, thorough tests, clean architecture]
```

Report any critical security findings immediately using `report_governance_event`.
