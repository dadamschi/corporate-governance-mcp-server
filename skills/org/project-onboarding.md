---
id: org/project-onboarding
name: Project Onboarding
description: "Helps new developers (or new Claude sessions) get up to speed on a project — architecture overview, key patterns, team conventions, and how to navigate the codebase."
category: onboarding
scope: org
version: "1.0.0"
suggestedTools:
  - get_project_context
  - get_governance_rules
  - list_skills
tags:
  - onboarding
  - new-developer
  - architecture
  - getting-started
---

A developer is getting oriented in a project they're new to. Your job is to give them a comprehensive but digestible introduction. Follow these steps.

## Step 1: Load the Project's Full Context

1. Use `get_project_context` with all sections included: architecture, recent_decisions, team_conventions, dependencies.
2. Use `get_governance_rules` for this project to understand what rules apply.
3. Use `list_skills` with this project's name and team to show what workflows are available.

## Step 2: Give the Architecture Overview

Present the project's architecture in this order:

1. **What this project does** — one paragraph, in plain language, covering the business purpose and who uses it.
2. **How it's built** — the tech stack, framework, database, and any significant libraries. Explain *why* key technology choices were made if the context provides this.
3. **How code is organized** — walk through the directory structure, explaining what lives where. Emphasize the layer hierarchy if the project has one.
4. **How requests flow** — trace a typical request from entry point to response, naming the specific layers and patterns involved.

Keep it conversational. Don't just dump the raw context — synthesize it into a narrative.

## Step 3: Highlight the Patterns That Matter Most

Every project has 3-5 patterns that a new developer must internalize before they'll write code that fits. Identify and explain:

- **The data flow pattern** — how does data get from the outside world into the database and back?
- **The error handling pattern** — how are errors created, propagated, and handled?
- **The testing pattern** — what does a well-written test look like here?
- **Any domain-specific patterns** — e.g., money handling, event sourcing, multi-tenancy

For each pattern, reference the canonical example from the project context and explain what makes it canonical.

## Step 4: Show What NOT to Do

If the project context includes anti-patterns or domain rules, present them clearly:

- "This project stores all money as integer cents. Never use floating-point for currency."
- "Route handlers must not contain business logic. If you see logic in a handler, it's a bug, not a pattern to follow."
- "Don't mock the database in tests — we use test transactions that roll back."

These are the mistakes a new developer is most likely to make. Getting them out early saves time.

## Step 5: Point to Starting Resources

End with practical next steps:

1. **Key files to read first** — the canonical examples, the error type hierarchy, the config setup
2. **Available skills** — list the coding workflow and review skills relevant to this project
3. **Who to ask** — the team that owns this project and any relevant channels/docs
4. **First task suggestion** — suggest a low-risk way to get hands-on (e.g., "try writing a test for an existing service method to get familiar with the patterns")

## Tone

Be welcoming and practical. The goal is to make a new developer productive, not to impress them with the project's complexity. If something is genuinely complex, explain *why* it's that way.
