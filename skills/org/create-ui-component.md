---
id: org/create-ui-component
name: Create UI Component (Design System Governed)
description: "Governed workflow for creating new UI components that adhere to design system standards. Includes duplicate checking, token validation, accessibility, and contribution guidance."
category: coding-workflow
scope: org
version: "1.0.0"
suggestedTools:
  - check_design_system
  - get_governance_rules
  - get_project_context
tags:
  - ui
  - component
  - design-system
  - frontend
  - react
---

# Create UI Component — Design System Governed Workflow

Follow this workflow whenever creating a new UI component. Every step is required. Do not skip steps or make assumptions about existing components.

## Step 1: Search Before You Build

**MANDATORY.** Before writing any component code, search the design system for existing components.

Call `check_design_system` with:
- `mode`: "search"
- `query`: A plain-language description of what the component should do (NOT the proposed name)

Example: Instead of searching "UserCard", search "card that displays a user's profile picture, name, and role"

**If strong matches are found (60%+ relevance):**
- Stop. Do not create a new component.
- Evaluate whether the existing component can be used directly, composed, or extended with a new variant.
- Only proceed to Step 2 if you have a documented reason why existing components genuinely cannot serve the use case.

**If no matches are found:**
- Proceed to Step 2, but note that new shared components should be contributed to the design system package, not created as project-local one-offs.

## Step 2: Define the Component Specification

Before writing code, define:

1. **Purpose**: One sentence describing what this component does and when it should be used
2. **Props API**: Every prop with name, type, required/optional, and default value
3. **Variants**: Visual variations (e.g., primary/secondary, compact/expanded)
4. **Accessibility**: Which ARIA pattern applies, keyboard interactions needed
5. **Responsive behavior**: How the component adapts across breakpoints
6. **Composition**: How this component works with other design system components

## Step 3: Validate Design Compliance

Call `check_design_system` with:
- `mode`: "validate"
- `component_name`: Your proposed name
- `description`: What it does
- `props`: Your proposed prop list
- `color_values`: Any color values you plan to use (these should be empty — use tokens)
- `spacing_values`: Any spacing values (these should be empty — use the scale)
- `has_accessibility`: true (you must include a11y)

**If validation fails:** Fix all issues before writing code. Do not proceed with non-compliant designs.

## Step 4: Implement with Design System Primitives

Build the component using these rules:

### Token Usage
- **Colors**: Only design tokens. Never hex, rgb, hsl, or named colors.
- **Spacing**: Only the spacing scale. Never arbitrary pixel or rem values.
- **Typography**: Only type scale tokens for font-size, line-height, weight, family.
- **Elevation**: Only elevation tokens for shadows.
- **Border radius**: Only radius tokens.

### Component Structure
- Import base primitives from the design system (Box, Flex, Stack, Grid, Text)
- Compose with existing design system components wherever possible
- Export a single named component with a TypeScript interface for props
- Provide default values for optional props
- Use `forwardRef` for components that accept refs

### Prop Conventions
- `variant` for visual style variants (not `type`, `style`, or `kind`)
- `size` using the standard scale: `"sm" | "md" | "lg"` (not `"small" | "medium" | "large"`)
- Boolean props prefixed with `is`, `has`, `should`, or `can`
- Event handlers prefixed with `on` (e.g., `onChange`, `onSelect`)
- `className` for style overrides (never `style` prop for design-system components)

## Step 5: Accessibility Implementation

Every component must include:

1. Appropriate `role` attribute if semantic HTML isn't sufficient
2. `aria-label` or `aria-labelledby` for interactive elements
3. Keyboard event handlers (`onKeyDown` at minimum)
4. Focus management (visible focus ring, logical tab order)
5. `prefers-reduced-motion` respect for any animations
6. Screen reader testing guidance in the component's test file

## Step 6: Write Tests

Following the testing governance skills:

1. **Unit tests** (Vitest): Props rendering, variant switching, callback firing
2. **Accessibility tests**: Use `axe-core` to validate WCAG 2.1 AA compliance
3. **Visual regression**: Storybook snapshot for each variant
4. **Keyboard tests**: Tab order, Enter/Space activation, Escape dismissal

## Step 7: Document

Create a Storybook story showing:
- Every variant
- Interactive playground with all props
- Accessibility notes
- Composition examples with other design system components
- Migration notes if replacing an existing pattern

## Step 8: Contribution Decision

If this component could be useful outside your project:
- Open a proposal in the design system repo
- Include the component spec from Step 2
- Reference this PR as the proof of concept
- The design system team will review for inclusion in the shared package

If this is genuinely project-specific, document why in the component file.
