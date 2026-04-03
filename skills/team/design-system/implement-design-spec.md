---
id: team/design-system/implement-design-spec
name: Implement Design Specification
description: "Governed workflow for translating a design specification (Figma, mockup, or written spec) into code using the design system's components and tokens."
category: coding-workflow
scope: team
teams:
  - design-system
  - frontend
  - qa
version: "1.0.0"
suggestedTools:
  - check_design_system
  - get_project_context
  - get_governance_rules
tags:
  - design-system
  - figma
  - implementation
  - frontend
---

# Implement Design Specification

Follow this workflow when translating a design spec (from Figma, a written spec, or a mockup) into production code. This ensures the implementation uses the design system rather than reinventing components.

## Step 1: Inventory the Design

Break the design into discrete UI elements. For each visible element, identify:

1. **What it is** (button, card, input, table, navigation, etc.)
2. **What it does** (action, display, input, navigation)
3. **Visual properties** (colors, spacing, typography, elevation, border radius)
4. **Interactive behavior** (hover, focus, active, disabled states)
5. **Responsive behavior** (how it adapts across breakpoints)

## Step 2: Map to Design System Components

For EACH element in the inventory, run `check_design_system` in search mode.

This is the most important step. Developers frequently create custom implementations of components that already exist. Search by PURPOSE, not by the name in the design file.

Example mapping process:
- Design shows a "hero banner" → search "large promotional banner with heading and call to action"
- Design shows a "filter bar" → search "horizontal bar with filter chips and search"
- Design shows a "data grid" → search "sortable table with pagination"

For each element, document:
- **Exact match**: Design system component name, import path, which variant/props to use
- **Partial match**: Which design system component gets you 80%+ there, what customization is needed
- **No match**: This element needs custom implementation — flag for Step 3

## Step 3: Handle Gaps

For elements with no design system match:

1. **Compose from primitives**: Can you build it from Box, Flex, Stack, Grid, Text?
2. **Extend existing**: Can you add a variant to an existing component?
3. **Build new**: Only if composition and extension both fail

For new builds, follow the `org/create-ui-component` skill workflow. This includes validation against design standards and the duplicate check.

## Step 4: Token Mapping

Map every visual property in the design to a design token:

| Design Property | Token to Use |
|----------------|-------------|
| Background color | `var(--color-surface-*)` or `var(--color-bg-*)` |
| Text color | `var(--color-text-*)` |
| Primary action color | `var(--color-primary-*)` |
| Padding/margin | `var(--spacing-*)` from the scale |
| Font size | `var(--type-*-size)` |
| Border radius | `var(--radius-*)` |
| Shadow/elevation | `var(--elevation-*)` |

**If the design uses a value not in the token system:**
- Do NOT hardcode it
- Check if a close token exists (designers sometimes use values slightly off from tokens)
- If no close match, raise it with the design team — it may be intentional and needs a new token, or it may be a design error

## Step 5: Build the Layout

Assemble components using design system layout primitives:

```tsx
import { Stack, Flex, Grid, Box } from "@yourorg/design-system";

// Use Stack for vertical layouts
<Stack spacing="4">
  <Heading size="lg">{title}</Heading>
  <Text color="secondary">{description}</Text>
</Stack>

// Use Flex for horizontal layouts
<Flex align="center" justify="between" gap="3">
  <Logo />
  <Navigation />
</Flex>

// Use Grid for grid layouts
<Grid columns={{ base: 1, md: 2, lg: 3 }} gap="4">
  {items.map(item => <Card key={item.id} {...item} />)}
</Grid>
```

## Step 6: Implement Responsive Behavior

Use the design system's breakpoint tokens:

- `base` (mobile first)
- `sm` (640px)
- `md` (768px)
- `lg` (1024px)
- `xl` (1280px)

Never use custom media queries with arbitrary pixel values. The design system's responsive props handle breakpoint mapping.

## Step 7: Verify Accessibility

For the complete implementation:

1. Tab through every interactive element — logical order, visible focus
2. Screen reader announcement — all content meaningful when read aloud
3. Color contrast — run axe-core, verify 4.5:1 for text
4. Keyboard-only operation — every action achievable without a mouse
5. Reduced motion — animations respect `prefers-reduced-motion`

## Step 8: Design QA Checklist

Before submitting for review, verify:

- [ ] Every component maps to a design system component (or has documented justification for custom)
- [ ] Zero hardcoded color, spacing, typography, elevation, or radius values
- [ ] All interactive elements have ARIA attributes and keyboard handlers
- [ ] Responsive behavior matches design across all breakpoints
- [ ] Dark mode works (if applicable — token-based styling handles this automatically)
- [ ] Loading, empty, and error states are handled
- [ ] `check_design_system` validate mode passes for any new components
