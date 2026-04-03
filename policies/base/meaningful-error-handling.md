---
id: quality/meaningful-error-handling
name: Meaningful Error Handling
scope: quality
severity: error
overridable: true
badExample: |
  try {
    await createUser(data);
  } catch (err) {
    console.log(err);
    throw err;
  }
goodExample: |
  try {
    await createUser(data);
  } catch (err) {
    throw new UserCreationError(
      `Failed to create user ${data.email}: ${err instanceof Error ? err.message : String(err)}`,
      { cause: err, userId: data.id }
    );
  }
---

Every catch block must add context before re-throwing or handling. Catching an error and immediately re-throwing it unchanged is noise. Catching and only logging it swallows information that callers need.

When handling errors:
- Wrap in a domain-specific error type that extends the project's base error class
- Include what operation failed and what input was involved (without logging secrets)
- Preserve the original error as `cause`
- Add machine-readable error codes where applicable
- Never use empty catch blocks
