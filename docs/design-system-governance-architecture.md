# Design System Governance — Architecture & Integration Design Document

**Corporate Governance MCP Server** | Version 1.0.0 | April 2026 | Platform Engineering Team

---

## Table of Contents

1. [Executive Summary](#1-executive-summary)
2. [Architecture](#2-architecture)
3. [Component Registry Schema](#3-component-registry-schema)
4. [Governance Policies](#4-governance-policies)
5. [Enterprise Skills](#5-enterprise-skills)
6. [Registry Generation Pipeline](#6-registry-generation-pipeline)
7. [Audit & Observability](#7-audit--observability)
8. [Implementation Roadmap](#8-implementation-roadmap)
9. [Architectural Decision Log](#9-architectural-decision-log)

---

## 1. Executive Summary

This document describes the architecture for integrating design system governance into the Corporate Governance MCP Server. The system prevents duplicate component creation, enforces design token usage, ensures accessibility compliance, and provides developers with real-time access to the design system's component inventory.

The integration is built on the same patterns as the existing governance infrastructure: a data store backed by flat files, an MCP tool that Claude calls at development time, governance policies, and enterprise skills. The design system team maintains a component registry as a build artifact, and the MCP server queries it to validate developer actions before code is written.

### 1.1 Problem Statement

In an organization with 50+ developers working across multiple repositories, design inconsistency compounds rapidly. Common failure modes include:

- Developers create components that duplicate existing design system components (often under different names)
- Hardcoded color, spacing, and typography values bypass the token system, breaking theme consistency and dark mode
- Raw HTML elements are used instead of accessible design system primitives
- New components are built without accessibility attributes (ARIA, keyboard, focus management)
- AI-assisted development accelerates these problems — Claude generates pixel-perfect UI that looks correct in isolation but violates organizational standards

### 1.2 Solution Overview

The design system governance layer adds a single new MCP tool (`check_design_system`), a new data store (`ComponentRegistry`), four governance policies, and three enterprise skills. It follows the existing three-layer governance architecture, **scoped to frontend projects only** — backend services, APIs, and shared libraries do not receive design system governance.

- **Layer 1 (npm package):** Design system rules are included in the `frontend-app` ESLint preset only — not in `api-service` or `shared-library` presets. The base CLAUDE.md references design system standards conditionally, gated on project type.
- **Layer 2 (project CLAUDE.md):** Frontend projects add design system configuration (package version, token overrides, component import paths). Backend projects omit this section entirely.
- **Layer 3 (MCP server):** The `get_governance_rules` tool filters `design-system` scope policies by project type. Only projects with `type: "frontend-app"`, `"component-library"`, or `"design-system"` receive these rules. The `check_design_system` tool remains callable by any project (a backend developer building an admin dashboard can still search components) but governance enforcement only applies to frontend-typed projects.

#### Project Type Scoping

The MCP server uses the project's `type` field (defined in `projects/{project}.json`) to determine which governance scopes apply:

| Project Type | Receives Design System Rules | Can Call `check_design_system` |
|---|---|---|
| `frontend-app` | Yes | Yes |
| `component-library` | Yes | Yes |
| `design-system` | Yes | Yes |
| `api-service` | **No** | Yes (advisory only) |
| `shared-library` | **No** | Yes (advisory only) |
| `cli-tool` | **No** | No |

This means the four design system policies (`use-design-tokens`, `no-duplicate-components`, `component-accessibility`, `use-design-system-primitives`) are never enforced on backend repos. A payments service will never be told to use design tokens. But if that same team builds an internal admin UI within a frontend project, the rules apply.

---

## 2. Architecture

### 2.1 Data Flow

The system follows a unidirectional data flow from the design system package to the governance server:

1. The design system team maintains components, tokens, and standards in the `@yourorg/design-system` package
2. A registry generator script runs as part of the design system's CI pipeline, producing `component-registry.json`
3. The `component-registry.json` is published alongside the design system package (or stored in a shared location)
4. The governance MCP server loads the registry via the `ComponentRegistry` store (60-second cache TTL)
5. When a developer works on a frontend-typed project, Claude calls `check_design_system` before creating components. The `get_governance_rules` tool only includes design-system scope policies for projects with a frontend type (`frontend-app`, `component-library`, `design-system`).
6. The tool queries the registry, returns results, and logs the interaction to the audit trail

```
┌──────────────────────┐     ┌──────────────────────┐     ┌──────────────────────┐
│  Design System Repo  │     │  Governance MCP       │     │  Developer's Claude  │
│                      │     │  Server               │     │  Session             │
│  src/components/     │     │                       │     │                      │
│  src/tokens/         │────▶│  ComponentRegistry    │◀────│  check_design_system │
│  src/standards.json  │     │  (component-registry  │     │  (search / validate) │
│                      │     │   .json)              │     │                      │
│  CI: generate-       │     │                       │────▶│  Results + component │
│  registry.ts         │     │  AuditLogger          │     │  API specs           │
└──────────────────────┘     └──────────────────────┘     └──────────────────────┘
```

### 2.2 Component Registry Store

The `ComponentRegistry` is a new data store following the same patterns as `PolicyStore` and `SkillStore`:

- Loads a single JSON file (`component-registry.json`) containing all components, tokens, and standards
- 60-second cache TTL with automatic refresh
- Semantic search across component names, descriptions, keywords, variants, and usage guidance
- Relevance scoring (0–100) with weighted factors:

| Match Type | Points | Rationale |
|---|---|---|
| Exact name match | 50 | Developer searched for the exact component |
| Name contains term | 30 | Partial name overlap is a strong signal |
| Keyword match | 25 | Keywords are curated by the design team for this purpose |
| Description match | 15 | Natural language overlap |
| Variant match | 15 | A variant might serve the exact use case |
| Usage guidance match | 10 | Weakest signal, but still relevant |
| Deprecated penalty | −20 | Favor current components over deprecated ones |

- Standards validation engine checking token usage, prop naming, accessibility, and anti-patterns

### 2.3 `check_design_system` Tool

A single MCP tool with two operational modes.

#### 2.3.1 Search Mode

**Purpose:** Find existing components before creating new ones. Accepts a natural-language description of what the component should do, plus an optional category filter. Returns ranked results with match confidence percentages and the full component API specification.

The search is designed to match by purpose, not name. Searching for "card that displays user profile info" will return `ProfileCard` even though "profile" doesn't appear in the search query. This prevents the common failure mode where developers create `UserCard` without knowing `ProfileCard` exists.

Response behavior based on match strength:

- **Strong matches (60%+):** Tool tells Claude the component likely already exists. Claude should use it, not create a new one.
- **Partial matches (30–59%):** Tool presents them for evaluation. Developer decides.
- **No matches:** Tool confirms this is a genuinely new component and directs to validate mode.

#### 2.3.2 Validate Mode

**Purpose:** Check a proposed component against design standards before writing code. Accepts the component name, description, proposed props, color/spacing values, and accessibility status.

Runs six compliance checks:

| Check | Severity | What It Validates |
|---|---|---|
| No Duplicate Components | Error/Warn | Re-runs search to catch proposals that overlap with existing components |
| Design Token — Color | Error | All color values must reference design tokens. Flags hardcoded hex/rgb/hsl values. |
| Design Token — Spacing | Error | All spacing values must use the spacing scale. Flags arbitrary px/rem values. |
| Prop Naming | Error | Prop names follow conventions: `variant` for styles, `sm`/`md`/`lg` for size, `is`/`has` for booleans. |
| Accessibility | Error/Warn | Component must include ARIA attributes, keyboard handlers, and semantic elements. |
| Anti-Patterns | Error | Description checked against known anti-patterns (inline styles, custom modals, z-index wars). |

---

## 3. Component Registry Schema

The `component-registry.json` file is the single source of truth for the MCP server's design system knowledge. It is generated by the design system's build pipeline and contains three top-level sections.

### 3.1 Registry Metadata

| Field | Type | Description |
|---|---|---|
| `packageName` | string | npm package name, e.g. `@yourorg/design-system` |
| `version` | string | Current package version (semver) |
| `generatedAt` | ISO 8601 | Timestamp of registry generation |
| `components` | array | All exported components (see 3.2) |
| `tokens` | array | Design tokens — color, spacing, typography, etc. (see 3.3) |
| `standards` | object | Org-wide design standards (see 3.4) |

### 3.2 Component Definition

Each component entry contains the full API surface that Claude needs to determine whether an existing component serves a developer's use case and how to use it correctly:

- **name, package, importPath, version** — identity and import resolution
- **description, usageGuidance** — natural language for semantic search and Claude's context
- **props** — full TypeScript prop interface with types, required/optional, defaults, and descriptions
- **variants** — visual style variations with descriptions of when to use each
- **keywords** — curated semantic terms for search matching (e.g., "submit", "cta" for Button)
- **category** — `layout`, `navigation`, `data-display`, `data-input`, `feedback`, `overlay`, or `utility`
- **a11y** — accessibility characteristics and requirements
- **compositionNotes** — how this component works with other design system components
- **deprecated / replacedBy** — migration guidance for components being phased out

### 3.3 Design Tokens

Tokens are the atomic visual values of the design system. Each token has a name (following the `category.concept.modifier` naming convention), a category (`color`, `spacing`, `typography`, `elevation`, `border-radius`, `breakpoint`, `animation`, `z-index`), the resolved CSS value, and optional deprecation metadata.

The MCP server uses tokens to validate that proposed components reference real token values rather than hardcoded alternatives.

### 3.4 Design Standards

Standards define the rules that apply across all components:

- **propNamingConventions:** Regex patterns for prop name validation (size scale, variant naming, boolean prefixes, event handler prefixes)
- **a11yRequirements:** ARIA, keyboard, contrast, focus, motion, screen reader requirements
- **compositionPatterns:** How to assemble layouts (Stack for vertical, Flex for horizontal, Grid for grids, Box as base)
- **antiPatterns:** Known bad practices that the validator rejects (inline styles, custom modals, z-index wars, custom breakpoints)
- **breakpoints:** The responsive breakpoint scale with token names and pixel values
- **spacingScale:** The spacing scale mapping token names to CSS values

---

## 4. Governance Policies

Four new policies are added to the `policies/design-system/` subdirectory:

| Policy ID | Scope | Overridable | Project Types | Description |
|---|---|---|---|---|
| `design-system/use-design-tokens` | quality | **No** | frontend-app, component-library, design-system | All visual properties (color, spacing, typography, elevation, radius, z-index) must reference design tokens. Hardcoded values are never permitted. |
| `design-system/no-duplicate-components` | architecture | Yes | frontend-app, component-library, design-system | Must search the design system before creating new components. Duplicate creation blocked unless an exception is granted. |
| `design-system/component-accessibility` | quality | **No** | frontend-app, component-library, design-system | WCAG 2.1 AA compliance required. ARIA attributes, keyboard navigation, semantic HTML, color contrast, motion preferences. |
| `design-system/use-design-system-primitives` | architecture | Yes | frontend-app, component-library, design-system | Use design system components instead of raw HTML for standard UI patterns. |

Token usage and accessibility are non-overridable because they have organization-wide impact: hardcoded values break theming across all products, and accessibility failures carry legal risk. The duplicate component and primitives policies allow exceptions for genuinely unique project-specific UI.

**Scope limitation:** All four policies are only served to frontend-typed projects (`frontend-app`, `component-library`, `design-system`). The `get_governance_rules` tool filters them out for `api-service`, `shared-library`, and `cli-tool` project types. This prevents backend developers from receiving irrelevant design system violations. See the Project Type Scoping table in section 1.2.

---

## 5. Enterprise Skills

Three new skills teach Claude how to work within the design system.

### 5.1 Create UI Component (org-scoped)

**ID:** `org/create-ui-component`

Available to all developers. An 8-step governed workflow that enforces search-before-build, specification definition, compliance validation, token-only styling, accessibility implementation, testing, documentation, and contribution decisions. Every step is mandatory. Claude will not proceed past Step 1 if strong matches are found.

**Steps:**

1. Search Before You Build (mandatory `check_design_system` search call)
2. Define the Component Specification (purpose, props, variants, a11y, responsive, composition)
3. Validate Design Compliance (`check_design_system` validate call)
4. Implement with Design System Primitives (tokens only, composition from Box/Flex/Stack/Grid)
5. Accessibility Implementation (ARIA, keyboard, focus, motion)
6. Write Tests (unit, a11y, visual regression, keyboard)
7. Document (Storybook stories for every variant)
8. Contribution Decision (propose to design system package if reusable)

### 5.2 Design System Contribution (team-scoped)

**ID:** `team/design-system/design-system-contribution`

Available to the design-system and frontend teams. Covers the workflow for adding new components, tokens, or variants to the shared package. Includes the deprecation process:

1. Mark the old component/token as `deprecated: true` in the registry
2. Set `replacedBy` to point to the replacement
3. Add a console warning in the deprecated component
4. Allow a migration period (minimum 2 sprints)
5. Provide a codemod or migration guide
6. Only remove after all consuming projects have migrated

Also requires re-running the registry generator after changes so the governance MCP server reflects the current state.

### 5.3 Implement Design Specification (team-scoped)

**ID:** `team/design-system/implement-design-spec`

Available to design-system, frontend, and QA teams. A step-by-step workflow for translating a design spec (Figma, mockup, or written) into code. The key step is mapping every visual element in the design to a design system component via the search tool. Elements without matches are built from design system primitives (Box, Flex, Stack, Grid, Text), not raw HTML.

**Steps:**

1. Inventory the Design (break into discrete UI elements)
2. Map to Design System Components (search by purpose for each element)
3. Handle Gaps (compose from primitives, extend existing, or build new)
4. Token Mapping (map every visual property to a token)
5. Build the Layout (assemble with layout primitives)
6. Implement Responsive Behavior (use breakpoint tokens, not custom media queries)
7. Verify Accessibility (tab order, screen reader, contrast, keyboard, motion)
8. Design QA Checklist (final verification before review)

---

## 6. Registry Generation Pipeline

### 6.1 Generator Script

The `scripts/generate-registry.ts` script scans the design system source and produces the `component-registry.json`. It expects component metadata in `{ComponentName}.meta.json` files alongside each component's source. This is the simplest integration point because it doesn't require changing component source code.

The generator accepts CLI arguments for source directory, token file, standards file, output path, package name, and version. It runs with `npx tsx` and has no dependencies beyond the Node standard library.

```bash
npx tsx scripts/generate-registry.ts \
  --source /path/to/design-system/src/components \
  --tokens /path/to/design-system/src/tokens/index.json \
  --standards /path/to/design-system/src/standards.json \
  --output design-system/component-registry.json \
  --package @yourorg/design-system \
  --version 3.2.0
```

### 6.2 `meta.json` File Format

Each component directory in the design system contains a metadata file:

```
src/components/
├── Button/
│   ├── Button.tsx          ← component source
│   ├── Button.types.ts     ← prop types
│   └── Button.meta.json    ← keywords, category, a11y, usage guidance
├── Card/
│   ├── Card.tsx
│   ├── Card.types.ts
│   └── Card.meta.json
└── ...
```

The `meta.json` fields:

- **description:** What the component does (used for semantic search)
- **usageGuidance:** When to use and when not to use it
- **props:** Array of `{ name, type, required, defaultValue, description }`
- **variants:** Array of `{ name, description }`
- **keywords:** Semantic search terms (curated by the design team)
- **category:** One of the seven component categories
- **a11y:** Accessibility characteristics
- **compositionNotes:** How to compose with other components
- **deprecated / replacedBy:** Migration metadata

### 6.3 CI Integration

Add the generator to the design system's CI pipeline:

1. After the build step completes successfully
2. Run: `npx tsx scripts/generate-registry.ts --source src/components --output dist/component-registry.json --version $PACKAGE_VERSION`
3. Publish the registry alongside the npm package (or to a shared artifact store)
4. The governance MCP server loads the registry on startup and refreshes every 60 seconds

### 6.4 Advanced Integration (Phase 4)

For organizations with Storybook or Figma as authoritative sources, the generator can be extended to:

- Query the Storybook metadata API for component stories and prop tables
- Use the Figma REST API to pull component definitions and design tokens from Figma files
- Parse TypeScript AST (via `ts-morph`) to extract prop interfaces and JSDoc automatically, reducing reliance on manual `meta.json` files

---

## 7. Audit & Observability

Two new audit event types are added:

| Event Type | What Is Logged |
|---|---|
| `component_search` | Query text, category filter, result count, top 3 matches with relevance scores, registry version |
| `design_system_checked` | Component name, description, compliance result (pass/fail), individual check results, registry version |

These events enable the platform team to track design system adoption metrics:

- How often developers search before creating components (compliance with the search-first policy)
- Which components are most frequently matched (informing design system investment priorities)
- What queries return zero results (identifying gaps in the design system)
- Validation failure rates by check type (identifying which standards developers struggle with most)
- Registry version usage (ensuring teams are running against the current design system)

---

## 8. Implementation Roadmap

| Phase | Deliverables | Dependencies | Timeline |
|---|---|---|---|
| **1** | ComponentRegistry store, `check_design_system` tool, 4 policies, 3 skills, sample registry | None — uses sample data | **Complete** |
| **2** | Registry generator script integrated into design system CI. `meta.json` files added to existing components. | Design system team adoption | 2 sprints |
| **3** | ESLint plugin rules for token usage and component imports. CI gate integration. | Phase 2 (real registry data) | 2 sprints |
| **4** | Storybook/Figma API integration. TypeScript AST parsing. Visual regression test governance. | Phase 3 + API access | 3–4 sprints |

Phase 1 is delivered with this document. The sample `component-registry.json` contains 8 representative components (Button, TextInput, Card, ProfileCard, DataTable, Modal, Toast, Navigation), 39 design tokens across 5 categories, and the full design standards configuration. This allows the governance system to be tested and refined before the design system team begins maintaining the registry.

---

## 9. Architectural Decision Log

### 9.1 Why a generated JSON registry, not a live API?

A build-time artifact is deterministic, versioned, and requires no runtime authentication. The MCP server operates in developer environments that may not have network access to internal APIs. A JSON file can be shipped alongside the npm package with zero infrastructure overhead. Live API integration (Storybook, Figma) is planned for Phase 4 as an enhancement, not a replacement.

### 9.2 Why semantic search, not exact name matching?

The core problem is that developers name things differently than the design system. A developer building a "UserCard" doesn't know to search for "ProfileCard." Keyword-based semantic matching with curated keywords (maintained by the design team via `meta.json`) bridges this gap without requiring NLP or embedding infrastructure.

### 9.3 Why one tool with two modes, not two tools?

Search and validate are two aspects of the same question: "Should I build this?" The search mode answers "Does it already exist?" and the validate mode answers "If I build it, does it meet standards?" Combining them reduces the tool count in Claude's context and makes the workflow clearer: search first, then validate.

### 9.4 Why are design system rules scoped to frontend projects only?

Design system governance addresses visual consistency, component reuse, and accessibility — concerns that are specific to projects that render UI. Backend services, APIs, shared libraries, and CLI tools have no design tokens, no component trees, and no WCAG obligations at the code level. Serving these rules universally would generate noise (irrelevant violations in every backend session), erode developer trust in the governance system, and waste Claude's context window on inapplicable policies. The highest level that makes sense is the `frontend-app` ESLint preset in Layer 1 and project-type filtering in Layer 3's `get_governance_rules` tool. The `check_design_system` tool itself remains callable from any project type — a backend developer building an admin UI in a separate frontend repo can still search the registry — but policy enforcement is gated on the project's declared type.

### 9.5 Why are token and accessibility policies non-overridable?

Hardcoded visual values have organization-wide impact: they break theming, dark mode, and brand consistency across every product. Unlike a coding pattern that affects one module, a single hardcoded color in a shared component can propagate to every application. Accessibility is a legal requirement under ADA, EAA, and AODA. Making these overridable would allow exceptions to compound into systemic compliance failures.
