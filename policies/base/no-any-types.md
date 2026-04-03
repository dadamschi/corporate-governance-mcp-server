---
id: quality/no-any-types
name: No any Type Usage
scope: quality
severity: error
overridable: true
badExample: |
  function processData(data: any): any {
    return data.map((item: any) => item.value);
  }
goodExample: |
  interface DataItem {
    value: string;
    metadata: Record<string, unknown>;
  }
  function processData(data: DataItem[]): string[] {
    return data.map((item) => item.value);
  }
---

TypeScript's type system is only valuable if it's actually used. The `any` type defeats the purpose of TypeScript entirely.

Instead of `any`, use:
- Specific interfaces or types for known shapes
- Generics when the type varies but has constraints
- `unknown` when you genuinely don't know the type (then narrow it with type guards)
- `Record<string, unknown>` for arbitrary key-value objects you'll validate at runtime
