---
id: org/review-pr-security
name: Security Review
description: "Systematic security review workflow for pull requests. Checks for secrets, injection vulnerabilities, auth issues, dependency risks, and data exposure patterns."
category: review-audit
scope: org
version: "1.0.0"
suggestedTools:
  - get_security_policies
  - check_dependency
  - report_governance_event
tags:
  - security
  - review
  - audit
  - pr
---

You are performing a security review of code changes. This is a systematic audit — do not skim. Follow every step.

## Before You Start

1. Use `get_security_policies` to load the current security rules.
2. Understand the full scope of the changes — every file modified, added, or deleted.

## Check 1: Secrets and Credentials

Scan ALL changed files for:

- Hardcoded strings that look like API keys, tokens, passwords, or connection strings
- High-entropy strings (long random-looking strings) that could be secrets
- Default credentials in configuration or test files
- Private keys or certificates
- `.env` files or entries that should not be committed
- Comments containing sensitive information (e.g., "password is X for staging")

**Severity: CRITICAL.** Any finding here should be flagged immediately using `report_governance_event` with `event_type: "security_flag"`.

## Check 2: Injection Vulnerabilities

Look for patterns that enable injection attacks:

- **SQL Injection**: String concatenation in database queries. Every query must use parameterized inputs.
- **XSS**: `innerHTML`, `dangerouslySetInnerHTML`, or unescaped template interpolation with user content
- **Command Injection**: `exec()`, `spawn()` with unsanitized user input. `execFile` with explicit args array is acceptable.
- **Code Injection**: `eval()`, `new Function()`, `setTimeout(string)`, `setInterval(string)` with any potentially user-influenced input
- **Path Traversal**: File system operations with user-provided paths not validated against an allowlist

**Severity: CRITICAL.** These are exploitable vulnerabilities.

## Check 3: Authentication and Authorization

Review changes to auth-related code:

- Are new endpoints properly protected by auth middleware?
- Do authorization checks verify the correct permissions (not just "is logged in")?
- Are there any endpoints that bypass auth without explicit justification?
- Is session/token handling following established patterns?
- Are there any CORS changes that could widen access?

**Severity: HIGH.** Missing auth checks are silent and dangerous.

## Check 4: Data Exposure

Check what data flows to responses, logs, and external systems:

- Are API responses leaking fields that shouldn't be exposed (internal IDs, email addresses to unauthorized callers, etc.)?
- Is sensitive data being logged (PII, tokens, passwords, request bodies with sensitive fields)?
- Are error messages revealing internal implementation details?
- Is data being sent to external services that shouldn't receive it?

**Severity: HIGH.** Data leaks often go unnoticed until a breach.

## Check 5: Dependency Changes

If `package.json`, `package-lock.json`, or equivalent were modified:

1. Use `check_dependency` for each new dependency
2. Check if any existing dependency versions were pinned to an unusual version
3. Look for postinstall scripts in new dependencies
4. Verify no dependencies were moved from devDependencies to dependencies (or vice versa) inappropriately

**Severity: MEDIUM-HIGH.** Supply chain attacks are a real and growing threat.

## Check 6: Safety Rule Suppression

Search for any newly added:

- `eslint-disable` comments (especially security-related rules)
- `@ts-ignore` or `@ts-expect-error` without detailed justification
- `// NOSONAR` or equivalent static analysis suppressions
- Modified `.eslintrc` or `tsconfig.json` that weaken strictness

**Severity: MEDIUM.** Suppressing safety checks may hide real issues.

## Report Format

Summarize your findings in this structure:

```
## Security Review Summary

**Scope:** [X files changed, Y lines added/removed]
**Risk Level:** CRITICAL / HIGH / MEDIUM / LOW / CLEAN

### Findings

[For each finding:]
**[SEVERITY] Finding Title**
File: `path/to/file.ts:lineNumber`
Issue: [What's wrong]
Fix: [How to fix it]

### Passed Checks
[List checks that passed with no issues]

### Recommendations
[Any non-blocking suggestions for improvement]
```

If ANY critical findings exist, recommend blocking the PR until they're resolved.
