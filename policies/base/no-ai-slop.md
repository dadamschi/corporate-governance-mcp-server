---
id: quality/no-ai-slop
name: No AI Slop Patterns
scope: quality
severity: warning
overridable: true
---

AI-generated code often includes telltale patterns that degrade codebase quality. Avoid these:

**Excessive comments**: Do not add comments that explain what the code obviously does. Comments should explain *why*, not *what*. A comment like `// loop through users` above a `for...of` loop adds nothing.

**Generic naming**: Variables named `data`, `result`, `item`, `temp`, `info`, `value`, `response` without domain context are a red flag. Use names that reflect the domain: `invoiceTotal`, `activeSubscriptions`, `userPreferences`.

**Wrapper functions that add no value**: Don't create a `fetchData()` that just calls `fetch()` with no additional logic. Every function should justify its existence.

**Over-abstraction**: Don't create interfaces, factories, or strategy patterns for things that have one implementation and no realistic prospect of a second one.

**Console.log left in**: Production code does not contain `console.log` for debugging. Use the project's logging framework with appropriate log levels.

**Boilerplate README headers**: Do not add file-level comments like "This module handles..." at the top of every file. The file name and exports should be self-documenting.
