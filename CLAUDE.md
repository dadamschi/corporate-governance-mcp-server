# Project: Corporate Governance MCP Server

## Overview

This is the Layer 3 component of the enterprise Claude governance system — a Model Context Protocol server that provides dynamic policy enforcement, project context, enterprise skills, design system validation, and audit logging to Claude at runtime. It serves 50+ developers across multiple repositories.

This server governs how Claude writes code for other teams. Mistakes here propagate across the entire organization. Treat every change as a change to the governance system itself, not just a codebase.

## Tech Stack

- Runtime: Node.js 20 + TypeScript 5.x (ESM, `"type": "module"`)
- Framework: MCP SDK (`@modelcontextprotocol/sdk`) with stdio and SSE transports
- Validation: Zod for tool input schemas
- Data: Flat files (markdown with YAML frontmatter for policies/skills, JSON for projects/contracts/registry)
- Testing: Vitest
- No database — all state is loaded from disk with cache TTLs

## Architecture

### Directory Structure

```
src/
├── index.ts          # Entry point — wires stores to tool handlers, starts transport
├── types/index.ts    # All type definitions (single file, shared across the project)
├── stores/           # Data stores — each loads flat files, caches, and queries
│   ├── policy-store.ts
│   ├── project-registry.ts
│   ├── skill-store.ts
│   ├── component-registry.ts
│   └── audit-logger.ts
└── tools/            # MCP tool handlers — one file per tool, thin delegation to stores
```

### Key Patterns

- **Stores are the only place that reads files.** Tool handlers never touch the filesystem directly. They call store methods and format the results.
- **Every store follows the same pattern:** constructor takes a directory/file path, loads data into a Map on startup, refreshes on a cache TTL (30-60 seconds), and exposes typed query methods plus markdown formatting methods.
- **Tool handlers are factory functions.** Each exports a schema (Zod object) and a `handle*` function that takes store/logger instances and returns an async handler. The entry point wires them together.
- **Every tool call is audited.** The AuditLogger is passed to every handler. If you add a new tool, it must log an event. No exceptions.

### Layer Hierarchy

Tool handlers → Stores → Filesystem. Never skip a layer.

## Rules

- Every new MCP tool must have a corresponding audit event type in `types/index.ts` and must log via AuditLogger.
- Non-overridable policies (security, accessibility, token usage) must stay non-overridable. Never change `overridable: false` to `true` on a security or design-system policy without platform team sign-off.
- New stores must follow the existing cache TTL pattern — load on construction, refresh when stale.
- Tool handler files export exactly two things: a `*Schema` object (Zod) and a `handle*` factory function. No side effects at import time.
- All skills are visible to all developers. Scope (org/team/project) indicates ownership, not access control. Only project-scoped skills are filtered by project name.
- Design system governance policies are only served to frontend-typed projects (`frontend-app`, `component-library`, `design-system`). Backend projects never receive them.
- The `architecture.rules` field in project configs is a flat string array of architectural and domain constraints. No file path references — rules are stable prescriptive statements, not code descriptions.
- Integration contracts should be generated from OpenAPI specs where possible (`scripts/generate-contract.ts`), not hand-maintained.

## Commands

```bash
npm run build        # Compile TypeScript to dist/
npm run test         # Run all Vitest tests
npm run test:watch   # Run tests in watch mode
npm run test:coverage # Run tests with coverage report
npm run dev          # Development with auto-reload (tsx watch)
npm run start:stdio  # Start with stdio transport (Claude Code)
npm run start:sse    # Start with SSE transport (network)
npm run typecheck    # Type-check without emitting
```

## Testing

Tests are in `src/__tests__/`. Test fixtures are in `src/__tests__/fixtures/` mirroring the production data structure (policies/, skills/, projects/, contracts/, design-system/).

The `data-integrity.test.ts` file validates the **production data** — not fixtures. It checks that all policy/skill IDs are unique, required frontmatter fields are present, no project overrides non-overridable rules, and all cross-references (contract paths, suggested tools) point to real things. If you add a new policy, skill, or project, these tests will catch misconfiguration.

## What NOT to Change Without Discussion

- The audit logging interface — downstream systems may depend on the event schema
- Non-overridable policy rules — these protect the organization from critical risks
- The store → tool handler wiring in index.ts — this is the server's dependency graph
- Skill visibility model — changing access control affects all 50+ developers
