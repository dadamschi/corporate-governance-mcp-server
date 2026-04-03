# Corporate Governance MCP Server

An MCP (Model Context Protocol) server that provides enterprise governance for Claude-assisted development. It serves governance rules, project context, integration contracts, enterprise skills, dependency policies, design system validation, and governance exception validation to Claude at runtime — with a full audit trail of every interaction.

## Documentation

- [Design System Governance Architecture](docs/design-system-governance-architecture.md) — How the design system integration works: component registry, duplicate detection, token validation, and accessibility enforcement.
- [Implementation Readiness Guide](docs/implementation-readiness-guide.md) — Organizational and technical decisions to make before deploying governance, plus a pre-flight checklist.

For the full three-layer governance architecture (npm package + CLAUDE.md + MCP server), see [enterprise-claude-governance-architecture.md](../enterprise-claude-governance-architecture.md) in the project root.

## Quick Start

```bash
npm install
npm run build

# Run with stdio transport (for Claude Code)
npm run start:stdio

# Run with SSE transport (for network deployment)
npm run start:sse

# Development with auto-reload
npm run dev
```

## Connecting to Claude Code

Add to your Claude Code settings (`~/.claude/settings.json`):

```json
{
  "mcpServers": {
    "corporate-governance": {
      "command": "node",
      "args": ["/path/to/corporate-governance-mcp-server/dist/index.js"]
    }
  }
}
```

Or for network deployment (SSE):

```json
{
  "mcpServers": {
    "corporate-governance": {
      "type": "sse",
      "url": "http://localhost:3100/sse"
    }
  }
}
```

## Tools

The server exposes ten MCP tools organized into five categories.

### Governance Rules

| Tool | Description |
|------|-------------|
| `get_governance_rules` | Returns active governance rules for a project, merged from organizational defaults and project-level overrides. Filters by scope (security, quality, architecture, testing). Call at the start of a coding session. |
| `get_security_policies` | Returns a focused, security-only view of non-overridable rules. Use when reviewing code for security issues or when a developer asks about security standards. |

### Project Context

| Tool | Description |
|------|-------------|
| `get_project_context` | Returns the architecture, patterns, canonical examples, domain rules, and integration points for a project. Use before writing any code to understand how a project is structured. |
| `get_integration_contract` | Returns the API contract (endpoints, models, auth, error codes) for an internal service. Use when building features that integrate with other services instead of guessing at the API shape. |
| `check_dependency` | Validates a package against organizational policies before installing it — approved/blocked lists, license compatibility, maintenance status. |

### Enterprise Skills

| Tool | Description |
|------|-------------|
| `list_skills` | Lists available enterprise skills, optionally filtered by project, category, or search terms. All skills are visible to all developers — pass a project name to also see project-scoped skills. Skills are reusable governed workflows — coding patterns, review checklists, onboarding guides. |
| `get_skill` | Loads the full instruction set for a specific skill. The instructions become Claude's workflow for the task, ensuring governed, consistent output across all developers. |

### Design System

| Tool | Description |
|------|-------------|
| `check_design_system` | Validates UI components against the design system. Two modes: **search** finds existing components matching a description (use before creating new components to prevent duplicates). **validate** checks a proposed component against design standards — token usage, prop naming, accessibility, and composition patterns. |

### Exception Handling & Audit

| Tool | Description |
|------|-------------|
| `validate_exception` | Validates a governance exception request. Scores the justification on four dimensions (reason, impact, mitigation, completeness) on a 20-point scale. Returns an approved formatted comment for code insertion, or specific feedback on what needs to be strengthened. Non-overridable rules (security) are always denied. |
| `report_governance_event` | Logs governance events to the audit trail — security flags, rule overrides, validation results. Every interaction is recorded for compliance. |

## Directory Structure

```
corporate-governance-mcp-server/
├── src/                          # TypeScript source
│   ├── index.ts                  # Server entry point, tool registration
│   ├── types/index.ts            # All type definitions
│   ├── stores/
│   │   ├── policy-store.ts       # Loads and merges governance policies
│   │   ├── project-registry.ts   # Manages project configs and contracts
│   │   ├── skill-store.ts        # Loads and serves enterprise skills
│   │   ├── component-registry.ts # Loads and queries design system registry
│   │   └── audit-logger.ts       # NDJSON audit trail writer
│   └── tools/                    # One file per MCP tool handler
│
├── policies/                     # Governance rule definitions
│   ├── base/                     # Quality and general rules
│   ├── security/                 # Non-overridable security rules
│   ├── testing/                  # Testing standards and requirements
│   ├── design-system/            # Design system governance rules
│   └── dependency-policy.json    # Package allow/block lists
│
├── projects/                     # Project configuration files
├── contracts/                    # Service integration contracts
│
├── skills/                       # Enterprise skill definitions
│   ├── org/                      # Available to all developers
│   ├── team/                     # Scoped to specific teams
│   │   ├── qa/                   # QA team testing skills
│   │   ├── payments/             # Payments team workflows
│   │   ├── frontend/             # Frontend team patterns
│   │   └── design-system/        # Design system team skills
│   └── project/                  # Scoped to specific projects
│       └── billing-service/
│
├── design-system/                # Design system registry
│   └── component-registry.json   # Generated component/token/standards catalog
│
├── scripts/                      # Build pipeline tools
│   └── generate-registry.ts      # Registry generator for design system CI
│
├── ci/                           # GitHub Actions workflow templates
│   ├── test-governance-gate.yml  # Testing CI gates
│   └── exception-collector.yml   # PR exception reporting
│
└── logs/                         # Audit logs (auto-created)
    └── audit.ndjson
```

## Adding Policies

Policies are markdown files with YAML frontmatter. Place them in `policies/{scope}/`:

```markdown
---
id: quality/no-any-types
name: No any Type Usage
scope: quality
severity: error
overridable: true
badExample: |
  const data: any = fetchData();
goodExample: |
  const data: unknown = fetchData();
---

Never use the `any` type in TypeScript. Use `unknown` and narrow, or define proper types.
```

**Frontmatter fields:**

| Field | Required | Description |
|-------|----------|-------------|
| `id` | yes | Unique identifier, e.g. `security/no-hardcoded-secrets` |
| `name` | yes | Human-readable name |
| `scope` | yes | `security`, `quality`, `architecture`, or `testing` |
| `severity` | yes | `error` (blocks merge), `warning` (advisory), or `info` |
| `overridable` | yes | `true` or `false`. Security rules should always be `false`. |
| `badExample` | no | Code example of a violation |
| `goodExample` | no | Code example of the correct approach |

**Policy subdirectories:** `base/`, `security/`, `quality/`, `architecture/`, `testing/`, `design-system/`

**Current policies:**

| ID | Scope | Overridable | Description |
|----|-------|-------------|-------------|
| `security/no-hardcoded-secrets` | security | no | No API keys, tokens, or credentials in code |
| `security/no-unsafe-patterns` | security | no | No eval, innerHTML, SQL concatenation |
| `security/no-disabled-lint-rules` | security | no | No eslint-disable or ts-ignore without governance exception |
| `quality/no-any-types` | quality | yes | No `any` type in TypeScript |
| `quality/meaningful-error-handling` | quality | yes | Catch blocks must add context |
| `quality/no-ai-slop` | quality | yes | No excessive comments, generic naming, valueless wrappers |
| `testing/require-playwright-tests` | testing | no | New features require Playwright tests |
| `testing/unit-test-coverage` | testing | yes | Coverage thresholds per directory (70-95%) |
| `testing/test-quality-standards` | testing | yes | Meaningful assertions, descriptive names, no empty tests |
| `testing/playwright-patterns` | testing | no | Page objects required, accessible selectors, no sleeps |
| `governance/exception-standards` | quality | no | Structured exception comments with quality validation |
| `design-system/use-design-tokens` | quality | no | All visual properties must use design tokens |
| `design-system/no-duplicate-components` | architecture | yes | Search design system before creating new components |
| `design-system/component-accessibility` | quality | no | WCAG 2.1 AA compliance for all UI components |
| `design-system/use-design-system-primitives` | architecture | yes | Use design system components, not raw HTML |

## Adding Projects

Projects are JSON files in `projects/`. Each file describes a project's architecture, team, rules, and integration points. See `projects/billing-service.json` for a complete example.

**Key fields:**

| Field | Required | Description |
|-------|----------|-------------|
| `name` | yes | Project identifier, e.g. `billing-service` |
| `description` | yes | What this project does and why it exists |
| `type` | yes | `api-service`, `frontend-app`, `shared-library`, `cli-tool`, or `monorepo` — determines which governance policies apply |
| `team` | yes | Owning team name |
| `stack` | yes | `runtime`, `framework`, `database`, `testFramework` |
| `architecture.overview` | yes | 2-3 paragraph description of the project's architecture |
| `architecture.directoryStructure` | yes | Directory layout as a tree string |
| `architecture.rules` | yes | Architectural and domain constraints Claude must follow (see below) |
| `architecture.layerHierarchy` | no | Ordered layer names, e.g. `["api", "services", "repositories", "database"]` |
| `canonicalExamples` | yes | Files that represent "the right way" — `label`, `path`, `rationale` |
| `ruleOverrides` | no | Project-specific policy severity overrides |
| `integrations` | no | Services this project depends on — `serviceName`, `protocol`, `contractPath` |

### Project Rules

The `architecture.rules` field is a flat array of strings — each one an architectural or domain constraint that Claude must follow when working in this project. These are prescriptive requirements, not descriptions of how the code currently works. They only change when the team makes a deliberate decision.

```json
"rules": [
  "Every API request follows: Route Handler → Input Validation (Zod) → Service → Repository → Database. Route handlers NEVER contain business logic.",
  "All monetary values use the Money value object. Never use raw numbers for currency. All storage is in integer cents.",
  "All Stripe calls go through the stripe-client integration wrapper. Never import Stripe directly in services.",
  "Stripe webhook handlers must be idempotent. Re-processing the same event must not create duplicate charges.",
  "All database writes that affect billing state must be wrapped in transactions."
]
```

Good rules are stable — they don't reference specific file paths (which rot) or describe current implementation (which drifts). Instead, they state constraints that Claude should enforce regardless of what the code looks like today.

## Adding Integration Contracts

Contracts are JSON files in `contracts/`. Each file defines a service's API endpoints, data models, auth requirements, and error codes.

### Generating from OpenAPI Specs

If your services have OpenAPI specifications, generate contracts automatically instead of maintaining them by hand:

```bash
npx tsx scripts/generate-contract.ts \
  --spec /path/to/user-service/openapi.yaml \
  --output contracts/user-service.json \
  --auth '{"type": "internal-mtls", "details": "Service-to-service calls use mTLS certificates managed by the platform team."}'
```

The generator extracts endpoints, request/response schemas, data models, and error codes from the spec. The only field that typically needs manual input is `auth.details` — the prose explanation of how to authenticate, which is passed via the `--auth` flag.

Run the generator as part of each service's CI pipeline so contracts stay in sync with the actual API. If a service doesn't have an OpenAPI spec, create the contract JSON manually — see `contracts/user-service.json` for the expected structure.

## Adding Skills

Skills are governed, reusable workflows that teach Claude how to perform tasks the way your organization expects. They are markdown files with YAML frontmatter, and the MCP server serves them to Claude at runtime based on the developer's team and project context.

### Scope Directories

Skills are organized into three scope tiers. **All skills are visible to all developers** — scope indicates who owns and maintains the skill, not who can use it. A frontend developer can use a QA team's testing skill, and a payments developer can reference the design system contribution workflow. This encourages cross-team knowledge sharing and prevents silos.

- `skills/org/` — **Owned by the platform/governance team.** Org-level skills define company-wide workflows that all teams should follow. These set the floor for how Claude works across the entire codebase.
- `skills/team/{team-name}/` — **Owned by a specific team.** Team skills encode specialized workflows (e.g., QA testing patterns, payment integration steps). Any developer can use them, but the owning team is responsible for keeping them current.
- `skills/project/{project-name}/` — **Owned by a specific project.** Project-scoped skills capture workflows unique to a single codebase. These are filtered by the `project` parameter — when a developer passes their project name to `list_skills`, they see project-scoped skills for that project alongside all org and team skills.

### Creating Org-Level Skills

Org-level skills are the primary way governance admins standardize how Claude operates across the organization. When you add a skill to `skills/org/`, every developer sees it when they call `list_skills`, and Claude can load it for any project.

Place the file in `skills/org/` and set `scope: org` in the frontmatter:

```markdown
---
id: org/create-api-endpoint
name: Create API Endpoint
description: "Step-by-step workflow for creating a new API endpoint that follows organizational patterns: route handler, input validation, service method, repository method, and tests."
category: coding-workflow
scope: org
version: "1.2.0"
suggestedTools:
  - get_project_context
  - get_governance_rules
  - check_dependency
tags:
  - api
  - endpoint
  - rest
  - new-feature
---

You are creating a new API endpoint. Follow this workflow exactly. Do not skip steps.

## Step 1: Gather Context
Before writing any code, use `get_project_context` to load the project's architecture...
```

**When to create an org-level skill:**

- The workflow applies to **all or most projects** (e.g., creating API endpoints, reviewing PRs for security, onboarding new developers)
- You want to **prevent inconsistency** across teams — without an org skill, each team's Claude sessions may approach the same task differently
- The workflow references **governance tools** (`get_governance_rules`, `check_dependency`, `validate_exception`) that are org-wide concerns
- You need an **auditable, versioned workflow** — skills have version fields, and every skill load is logged to the audit trail

**When to use team or project scope instead:**

- The workflow is specific to one team's technology or domain (e.g., Stripe integration patterns belong in `team/payments/`)
- The workflow depends on project-specific architecture that doesn't generalize (e.g., a billing metering pipeline belongs in `project/billing-service/`)

### Creating Team-Level Skills

Team skills live in `skills/team/{team-name}/` and are visible to all developers. The `teams` field in frontmatter indicates which team owns and maintains the skill — it does not restrict access:

```markdown
---
id: team/qa/write-api-tests
name: Write Playwright API Tests
description: "QA-governed workflow for Playwright API tests..."
category: coding-workflow
scope: team
teams:
  - qa
  - payments
  - frontend
version: "1.0.0"
suggestedTools:
  - get_project_context
  - get_integration_contract
tags:
  - playwright
  - api
  - testing
---

Full instructions here...
```

### Skill Frontmatter Reference

| Field | Required | Description |
|-------|----------|-------------|
| `id` | yes | Unique identifier, e.g. `org/create-api-endpoint` or `team/qa/write-api-tests` |
| `name` | yes | Human-readable name |
| `description` | yes | One-line summary — shown in the `list_skills` catalog |
| `category` | yes | `coding-workflow`, `review-audit`, `onboarding`, or `custom` |
| `scope` | yes | `org` (everyone), `team` (named teams), or `project` (named projects) |
| `teams` | team scope | Array of team names that own/maintain this skill (informational — does not restrict access) |
| `projects` | project scope | Array of project names this skill applies to (used for filtering in `list_skills`) |
| `version` | yes | Semver string for tracking updates |
| `suggestedTools` | no | MCP tools this skill recommends Claude call during the workflow |
| `tags` | no | Search keywords for discoverability |

### Skill Categories

**Categories:** `coding-workflow`, `review-audit`, `onboarding`, `custom`

### Ownership

Org-level skills (`skills/org/`) are owned by the platform/governance team. Changes should go through the same review process as governance policy changes — they affect every developer's Claude experience. Team and project skills can be managed by the respective team leads.

**Current skills:**

| ID | Category | Scope | Description |
|----|----------|-------|-------------|
| `org/create-api-endpoint` | coding-workflow | org | 9-step architecture-enforcing API endpoint workflow |
| `org/review-pr-security` | review-audit | org | Systematic 6-check security review for PRs |
| `org/governance-compliance-audit` | review-audit | org | Full module audit against governance rules |
| `org/project-onboarding` | onboarding | org | New developer orientation for any project |
| `org/request-governance-exception` | custom | org | Guided workflow for requesting rule exceptions |
| `team/qa/playwright-foundations` | custom | team (all) | Page object model, fixtures, selectors, test config |
| `team/qa/write-api-tests` | coding-workflow | team (all) | Playwright API test patterns and coverage requirements |
| `team/qa/write-integration-tests` | coding-workflow | team (all) | Multi-step user journey test patterns |
| `team/qa/write-ui-tests` | coding-workflow | team (all) | UI rendering, accessibility, and responsive test patterns |
| `team/qa/write-unit-tests` | coding-workflow | team (all) | Vitest unit test standards and mocking strategy |
| `team/payments/stripe-integration` | coding-workflow | team (payments) | Stripe API calls, webhooks, idempotency patterns |
| `team/frontend/create-react-component` | coding-workflow | team (frontend) | React component patterns with accessibility |
| `project/billing-service/add-billing-event` | coding-workflow | project | Full metering pipeline from ingestion to Stripe sync |
| `org/create-ui-component` | coding-workflow | org | Design system governed component creation workflow |
| `team/design-system/design-system-contribution` | coding-workflow | team (design-system, frontend) | Contributing components/tokens to the shared design system |
| `team/design-system/implement-design-spec` | coding-workflow | team (design-system, frontend, qa) | Translating design specs to code using design system |

## Design System Integration

The governance server validates UI components against your organization's design system through the `check_design_system` tool. This prevents duplicate components, enforces token usage, and ensures accessibility compliance.

### Component Registry

The design system team maintains a `component-registry.json` file generated as a build artifact from the design system package. It catalogs every exported component, its props API, variants, keywords, accessibility characteristics, and the full set of design tokens and standards.

Location: `design-system/component-registry.json`

### How It Works

**Duplicate Detection (search mode):**
When a developer asks Claude to create a new UI component, Claude calls `check_design_system` with a description of what the component should do. The tool searches the registry by purpose and function — not just name matching. A request for "UserCard" will match `ProfileCard` if it serves the same purpose. Strong matches (60%+ relevance) block creation and present the existing component's full API instead.

**Standards Validation (validate mode):**
Before building a new component, Claude validates the proposal against design standards: Are color values referencing tokens? Is spacing using the scale? Do prop names follow conventions? Are accessibility attributes planned? Does the description match any known anti-patterns?

### Registry Generator

Run the generator script as part of your design system's CI pipeline:

```bash
npx tsx scripts/generate-registry.ts \
  --source /path/to/design-system/src/components \
  --tokens /path/to/design-system/src/tokens/index.json \
  --standards /path/to/design-system/src/standards.json \
  --output design-system/component-registry.json \
  --package @yourorg/design-system \
  --version 3.2.0
```

The generator reads component metadata from `{ComponentName}.meta.json` files alongside each component's source. See `scripts/generate-registry.ts` for the expected file structure and customization points.

### CLI Option

```
--design-registry design-system/component-registry.json   Design system registry path
```

## Governance Exceptions

When a developer needs to bypass an overridable rule, the exception system requires a structured justification:

```typescript
// @governance-exception quality/no-any-types
// Reason: The Stripe webhook SDK returns event.data.object as a 100+ member union...
// Impact: If Stripe changes the payload shape, we get a runtime error instead of compile error...
// Mitigation: validateWebhookPayload() performs runtime validation. Integration test covers all types.
// Expires: 2026-07-01
// Score: 18/20 | APPROVED
```

The `validate_exception` tool scores each field and rejects lazy justifications ("too hard", "no time", "it works"). Security rules cannot be excepted — those require an issue in the governance repo for platform team review.

CI scans every PR for exception comments, posts a summary on the PR for reviewers, flags expired exceptions, and fails the build for bare `eslint-disable`/`@ts-ignore` without a governance exception.

## CI Workflows

Two GitHub Actions workflows are provided in `ci/`:

**`test-governance-gate.yml`** — four parallel jobs that all must pass:
1. Unit test coverage thresholds on changed files
2. Full Playwright suite (API, integration, UI, multi-browser)
3. Test quality static analysis (assertion quality, naming, anti-patterns)
4. Test presence verification (new source files have corresponding tests)

**`exception-collector.yml`** — scans PRs for governance exceptions and posts a reviewable summary. Fails on bare lint suppressions without governance exception comments.

Copy these into each project's `.github/workflows/` directory.

## CLI Options

```
--transport stdio|sse       Transport mode (default: stdio)
--port 3100                 SSE port (default: 3100)
--data-dir .                Base directory for all data directories
--policies-dir policies     Policies directory
--projects-dir projects     Projects directory
--contracts-dir contracts   Contracts directory
--skills-dir skills         Skills directory
--dep-policy policies/dependency-policy.json  Dependency policy file
--audit-log logs/audit.ndjson                 Audit log file path
```

## Audit Logging

Every tool call is logged as NDJSON to the audit log file. Each event includes a UUID, timestamp, event type, project context, and full request details. Event types: `rules_requested`, `project_context_requested`, `integration_contract_requested`, `dependency_checked`, `skill_listed`, `skill_requested`, `security_flag`, `rule_overridden`, `code_validated`, `design_system_checked`, `component_search`.

To ship events to an external system (Datadog, Splunk, CloudWatch), replace the `AuditLogger` writer — the interface stays the same.
