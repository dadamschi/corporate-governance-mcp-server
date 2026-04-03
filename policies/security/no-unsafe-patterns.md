---
id: security/no-unsafe-patterns
name: No Unsafe Code Patterns
scope: security
severity: error
overridable: false
badExample: |
  eval(userInput);
  element.innerHTML = userProvidedHtml;
  db.query(`SELECT * FROM users WHERE id = '${userId}'`);
goodExample: |
  // Use parameterized queries
  db.query("SELECT * FROM users WHERE id = $1", [userId]);
  // Use safe DOM methods
  element.textContent = userProvidedText;
  // Use established template/parsing libraries for dynamic execution
---

Never use patterns that enable injection attacks or arbitrary code execution:
- `eval()` or `new Function()` with any user-influenced input
- `innerHTML` or `dangerouslySetInnerHTML` with unescaped content
- String concatenation in SQL queries (use parameterized queries)
- `child_process.exec()` with user-influenced arguments (use `execFile` with explicit args array)
- Dynamic `require()` or `import()` with user-controlled paths

These patterns are the most common source of critical security vulnerabilities. There are no acceptable exceptions.
