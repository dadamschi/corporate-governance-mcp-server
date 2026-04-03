---
id: security/no-hardcoded-secrets
name: No Hardcoded Secrets
scope: security
severity: error
overridable: false
badExample: |
  const API_KEY = "sk-1234567890abcdef";
  const dbPassword = "hunter2";
goodExample: |
  const API_KEY = process.env.API_KEY;
  if (!API_KEY) throw new ConfigError("API_KEY environment variable is required");
---

Never hardcode secrets, API keys, tokens, passwords, or credentials anywhere in the code. This includes:
- String literals that look like API keys or tokens
- Passwords or connection strings in configuration objects
- Private keys or certificates embedded in source files
- Default credentials in test files that match production patterns

Always use environment variables loaded at application startup, validated immediately, and typed through a configuration module. Reference the project's config pattern for the correct approach.
