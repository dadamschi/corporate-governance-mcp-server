---
id: security/no-hardcoded-secrets
name: No Hardcoded Secrets
scope: security
severity: error
overridable: false
badExample: |
  const API_KEY = "sk-live-abc123";
goodExample: |
  const API_KEY = process.env.API_KEY;
---

Never hardcode secrets, API keys, tokens, or credentials in source code.
