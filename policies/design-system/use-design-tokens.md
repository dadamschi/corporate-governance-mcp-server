---
id: design-system/use-design-tokens
name: Use Design Tokens for All Visual Properties
scope: quality
severity: error
overridable: false
badExample: |
  const StyledCard = styled.div`
    background: #f3f4f6;
    padding: 12px;
    border-radius: 6px;
    color: rgb(55, 65, 81);
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1);
  `;
goodExample: |
  const StyledCard = styled.div`
    background: var(--color-surface-secondary);
    padding: var(--spacing-3);
    border-radius: var(--radius-md);
    color: var(--color-text-primary);
    box-shadow: var(--elevation-sm);
  `;
---

Never use hardcoded color, spacing, typography, elevation, border-radius, or z-index values. All visual properties must reference design tokens from the design system.

This is non-overridable because hardcoded values create visual inconsistency across products, make theme changes impossible, and break dark mode. Every instance of a hardcoded visual value is a maintenance liability that compounds across 50+ developers.

When writing CSS, styled-components, Tailwind classes, or inline styles:

1. **Colors**: Use token references (`var(--color-*)`, `theme.colors.*`, or the corresponding Tailwind class). Never use hex values, `rgb()`, `hsl()`, or named CSS colors.
2. **Spacing**: Use the spacing scale (`var(--spacing-*)`, `theme.spacing.*`). Never use arbitrary pixel or rem values for margin, padding, or gap.
3. **Typography**: Use type scale tokens for font-size, line-height, font-weight, and font-family.
4. **Elevation/Shadow**: Use elevation tokens. Never write custom `box-shadow` values.
5. **Border radius**: Use radius tokens. Never use arbitrary radius values.
6. **Z-index**: Use z-index tokens from the stacking scale. Never use arbitrary z-index numbers.

Run `check_design_system` in validate mode to verify token usage before submitting code.
