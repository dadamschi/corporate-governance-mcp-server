# Implementation Readiness Guide

**Corporate Governance MCP Server**

Organizational and Technical Decisions for Enterprise Claude Governance

Platform Engineering Team · April 2026
*INTERNAL — NOT FOR EXTERNAL DISTRIBUTION*

---

## Purpose

This document is a readiness checklist for teams preparing to implement the Corporate Governance MCP Server. It covers the organizational decisions that determine whether governance succeeds, and the technical decisions that shape how the system is deployed and scaled.

Work through each section with your platform team, engineering leads, and security stakeholders before writing configuration files. The decisions made here will directly shape your policies, skills, project configs, and deployment architecture.

---

## 1. Organizational Decisions

### 1.1 Ownership

**Question:** Who owns the governance server? Someone must merge policy changes, review skill PRs, respond when teams push back on rules, and be accountable when governance blocks a deploy.

This is almost always the platform engineering team, but it needs to be explicit. Without a named owner, the governance system becomes stale or gets ignored within months. The owner is responsible for the feedback loop: when a rule causes friction, someone must evaluate whether the rule is wrong or the code is wrong.

**Decision Checklist**

- **Owning team:** _______________________________________________
- **Primary contact:** _______________________________________________
- **Escalation path:** When a developer disagrees with a rule, where does it go?
- **Review cadence:** How often are policies and skills reviewed for relevance?

### 1.2 Enforcement Philosophy

**Question:** Hard gates from day one, or warnings first?

Starting with everything as an error means teams hit friction immediately and may resist adoption. Starting with warnings means you get adoption but no enforcement. Most organizations do better with a phased approach: errors for security rules only, warnings for quality and architecture rules, then tightening over time as teams calibrate.

| Rule Category | Recommended Start | Tighten After |
|---|---|---|
| **Security** | Error (hard gate) | Never weaken |
| **Architecture** | Warning | 2–3 sprints of adoption |
| **Quality** | Warning | After pilot team feedback |
| **Testing** | Warning (coverage), Error (Playwright required) | After test infrastructure is stable |
| **Design System** | Warning (frontend projects only) | After design system registry is maintained by CI |

**Decision Checklist**

- **Starting severity for quality rules:** error / warning / info
- **Starting severity for architecture rules:** error / warning / info
- **Criteria for tightening:** _______________________________________________
- **Who decides when to tighten:** _______________________________________________

### 1.3 Pilot Projects

**Question:** Which 2–3 repos go first?

You need pilot projects with teams that are willing to iterate with you. Don't roll out to all developers on day one. The pilot teams will surface every rough edge in your policies and skills before it hits the wider organization.

**Ideal Pilot Characteristics**

- Active development (not maintenance-mode repos)
- Team that will give candid feedback
- Mix of project types (one API service, one frontend app)
- Representative of your most common tech stack

**Decision Checklist**

- **Pilot project 1:** _______________________________________________
- **Pilot project 2:** _______________________________________________
- **Pilot project 3 (optional):** _______________________________________________
- **Pilot duration:** ___________ sprints before wider rollout
- **Success criteria:** What tells you the pilot worked?

### 1.4 Feedback Process

**Question:** When a developer says a rule is wrong or a skill doesn't fit their workflow, what's the process?

If the answer is "file a ticket and wait," adoption will stall. You need a fast feedback loop. The recommended approach is a governance PR process: teams propose changes to policies and skills via pull requests to the governance repo, reviewed and merged by the owning team within one sprint.

**Decision Checklist**

- **Feedback mechanism:** GitHub issues / PR process / Slack channel / other
- **SLA for feedback response:** _______________________________________________
- **Who reviews governance PRs:** _______________________________________________

### 1.5 Project Config Authorship

**Question:** Who writes each project's configuration?

The platform team provides the template, but the project config (architecture overview, rules, canonical examples) should be authored by someone who actually works in that codebase. They know the patterns, the constraints, and the reasons behind them. The platform team reviews for consistency.

**Decision Checklist**

- **Template provider:** Platform team / governance repo template
- **Config author:** Project tech lead / senior engineer on each team
- **Reviewer:** Platform team for consistency check

### 1.6 OpenAPI Spec Availability

**Question:** Do your services already have OpenAPI specifications?

If yes, integration contracts can be generated automatically from specs using the provided generator script. If no, you're asking someone to hand-write JSON contracts. Decide whether that effort is worth it now or whether you start without cross-service context and add it later.

**Decision Checklist**

- **Services with OpenAPI specs:** _______________________________________________
- **Services without specs:** _______________________________________________
- **Plan for services without specs:** Hand-write / generate specs first / defer

---

## 2. Technical Decisions

### 2.1 Transport Mode

**Question:** Stdio or SSE?

| | Stdio (Local) | SSE (Network) |
|---|---|---|
| **How it works** | MCP server runs as a subprocess on each developer's machine | Central server, all developers connect over the network |
| **Deployment** | No infrastructure needed. Distributed with governance npm package. | Requires a host, TLS, authentication, monitoring. |
| **Policy updates** | Requires npm package update + restart. Developers control timing. | Instant propagation. One deploy updates all sessions. |
| **Availability** | Always available (local). No single point of failure. | Central server is a dependency for every developer's Claude session. |
| **Best for** | Pilot phase, small orgs, offline development | Large orgs needing instant policy control and centralized audit |

**Decision Checklist**

- **Transport mode:** stdio / SSE / start with stdio, migrate to SSE
- **If SSE — hosting:** _______________________________________________
- **If SSE — availability SLA:** _______________________________________________

### 2.2 Authentication

**Question:** How do developers authenticate with the MCP server?

For stdio, authentication is implicit — the server runs locally with the developer's filesystem access. For SSE, you need an auth strategy. Your existing service mesh (mTLS) is the cleanest option if you have one. Otherwise, you're standing up token-based auth for an internal tool.

**Decision Checklist**

- **Auth mechanism:** mTLS / bearer token / API key / SSO integration
- **Token distribution:** How do developers get credentials?
- **Rotation policy:** _______________________________________________

### 2.3 Audit Log Destination

**Question:** Where do audit events go?

NDJSON to disk works for a pilot. For production, you need to decide whether audit events go to your existing observability stack (Datadog, Splunk, CloudWatch) or a dedicated store. This matters for compliance — if someone asks "what governance rules were active when this code was written," you need to be able to answer.

**Decision Checklist**

- **Pilot phase:** Local NDJSON file (default)
- **Production phase:** Datadog / Splunk / CloudWatch / other
- **Retention period:** _______________________________________________
- **Who queries audit data:** Platform team / security team / compliance

### 2.4 Developer Config Distribution

**Question:** How do developers get the MCP server configured in their Claude Code settings?

Someone has to add the mcpServers block to every developer's Claude Code settings. Options include the governance npm package's init command, dotfiles management, or an org-level Claude Code settings file.

**Decision Checklist**

- **Distribution method:** npm init command / dotfiles / org settings / manual
- **Update mechanism:** How are config changes pushed to developers?

### 2.5 Cache and Refresh Strategy

**Question:** How quickly must policy changes propagate?

The server currently refreshes policies every 30 seconds and skills/projects every 60 seconds by polling the filesystem. For file-based storage this is adequate. If you move to a database or API backend later, consider whether push-based invalidation is needed for urgent security policy updates.

**Decision Checklist**

- **Policy refresh TTL:** 30 seconds (default) / _______________
- **Acceptable propagation delay for security changes:** _______________
- **Future backend:** Files (current) / database / API

### 2.6 Layer 1 Sequencing

**Question:** Do you need the governance npm package (Layer 1) before the MCP server (Layer 3)?

Technically no — you can start with just the MCP server and CLAUDE.md files. But without the npm package, you don't have ESLint rules, CI gates, or a clean onboarding init command. The MCP server governs Claude's behavior at development time; the npm package governs the code after the fact via CI. Both matter, but you can sequence them.

**Decision Checklist**

- **Start with:** MCP server only / npm package only / both
- **Target for Layer 1:** Sprint ___________ / not planned yet

### 2.7 Language and Stack Compatibility

**Question:** Does your organization use languages other than TypeScript/JavaScript?

The MCP server itself is language-agnostic — it serves governance rules, project context, and skills to Claude over the MCP protocol regardless of what language the consuming project uses. Claude receives the same policies and architectural constraints whether the developer is writing Python, Go, Java, or TypeScript.

However, the current policy examples, canonical code samples, ESLint rules, and CI scripts are TypeScript-specific. If your organization has significant non-TypeScript codebases, you will need to adapt these artifacts. The policies (markdown) and project configs (JSON) work as-is. The ESLint rules and CI scripts need language-specific equivalents.

**Decision Checklist**

- **Primary languages in the org:** _______________________________________________
- **Non-JS/TS repos that need governance:** _______________________________________________
- **Language-specific adaptations needed:** Linting / CI gates / code examples / none

---

## 3. Recommended Implementation Sequence

Once you've answered the questions above, implementation follows a natural sequence. Each phase builds on the previous one and can be validated before moving forward.

### Phase 1: Foundation (Weeks 1–4)

1. Install the MCP server with stdio transport for 2–3 pilot projects
2. Write project configs for each pilot (architecture overview, rules, canonical examples)
3. Enable security policies as errors, all other policies as warnings
4. Create 3–5 org-level skills for the most common workflows
5. Run for 2 sprints, collect feedback from pilot teams

### Phase 2: Calibration (Weeks 5–8)

1. Tighten quality/architecture rules based on pilot feedback
2. Add team-level skills from pilot teams' specialized workflows
3. Generate integration contracts from OpenAPI specs (where available)
4. Set up CI gates (governance npm package) for pilot projects
5. Begin design system integration (if frontend projects are in scope)

### Phase 3: Scale (Weeks 9+)

1. Roll out to remaining projects with lessons from pilot
2. Deploy SSE transport if centralized management is needed
3. Connect audit log to observability stack
4. Establish governance PR process for ongoing rule changes

---

## 4. Pre-Flight Checklist

Before your first pilot deployment, confirm the following:

| ☐ | Item | Status |
|---|---|---|
| ☐ | Governance server owner identified and communicated to engineering | |
| ☐ | Enforcement severity decided for each rule category | |
| ☐ | 2–3 pilot projects selected with willing teams | |
| ☐ | Feedback process defined and communicated | |
| ☐ | Transport mode chosen (stdio for pilot is recommended) | |
| ☐ | Developer config distribution method decided | |
| ☐ | Audit log destination decided (local file is fine for pilot) | |
| ☐ | Project configs written for each pilot project | |
| ☐ | At least 3 org-level skills created and reviewed | |
| ☐ | Security policies reviewed and confirmed as non-overridable | |
| ☐ | CLAUDE.md template created for pilot projects | |
| ☐ | OpenAPI spec availability assessed for integration contracts | |
