---
id: team/design-system/design-system-contribution
name: Contribute to Design System
description: "Governed workflow for proposing and contributing new components, tokens, or patterns to the shared design system package."
category: coding-workflow
scope: team
teams:
  - design-system
  - frontend
version: "1.0.0"
suggestedTools:
  - check_design_system
  - get_governance_rules
tags:
  - design-system
  - contribution
  - component
  - tokens
---

# Contribute to the Design System

Follow this workflow when adding new components, tokens, patterns, or variants to the shared design system package (`@yourorg/design-system`).

## Contribution Types

### New Component
1. **Validate need**: Run `check_design_system` search to confirm no existing component covers this use case
2. **Proposal**: Create a component spec with purpose, props API, variants, accessibility, responsive behavior
3. **Review gate**: The design system team must approve the spec before implementation
4. **Implementation**:
   - Build in the design system package, not in a consuming project
   - Follow the package's component template structure
   - Use base primitives (Box, Flex, Text, etc.) as building blocks
   - All styling via design tokens — zero hardcoded values
   - Export from the package's public API barrel file
5. **Documentation**: Storybook story with all variants, interactive playground, accessibility notes
6. **Testing**: Unit tests, a11y tests (axe-core), visual regression snapshots
7. **Registry update**: Run the registry generator to update `component-registry.json`

### New Design Token
1. **Validate need**: Check existing tokens — is there a token that already serves this purpose?
2. **Naming**: Follow the token naming convention: `{category}.{concept}.{modifier}`
   - Colors: `color.primary.500`, `color.surface.secondary`
   - Spacing: `spacing.4`, `spacing.8`
   - Typography: `type.heading.lg`, `type.body.sm`
3. **Approval**: Token additions affect every product — the design system team must approve
4. **Implementation**: Add to the token definition file, regenerate CSS custom properties and JS exports
5. **Registry update**: Run the registry generator

### New Variant to Existing Component
1. **Validate with component owner**: Check if the variant makes sense for the component
2. **Backward compatible**: Adding a variant must not change behavior for existing usage
3. **Update props**: Add to the variant union type
4. **Update Storybook**: Add the new variant to the component's stories
5. **Registry update**: Run the registry generator

## Deprecation Process

When replacing a component or token:
1. Mark the old component/token as `deprecated: true` in the registry
2. Set `replacedBy` to point to the replacement
3. Add a console warning in the deprecated component
4. Allow a migration period (minimum 2 sprints)
5. Provide a codemod or migration guide
6. Only remove after all consuming projects have migrated

## Registry Generator

After any change, run the registry generator:

```bash
npm run generate-registry
```

This updates `component-registry.json` which the governance MCP server uses for design system validation. Without this step, the MCP server won't know about your changes.

## Quality Gate

Before merging any design system contribution:
- All existing tests pass (no regressions)
- New tests cover the contribution
- Storybook builds successfully
- Accessibility audit passes (axe-core, WCAG 2.1 AA)
- Registry generator runs without errors
- Design system team has approved the PR
