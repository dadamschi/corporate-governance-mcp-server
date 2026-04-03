---
id: design-system/use-design-system-primitives
name: Use Design System Primitives
scope: architecture
severity: error
overridable: true
badExample: |
  // Using raw HTML elements instead of design system primitives
  <button className="btn btn-primary" onClick={handleSubmit}>
    Submit
  </button>
  <input type="text" className="input" placeholder="Search..." />
  <div className="modal-overlay">
    <div className="modal-content">...</div>
  </div>
goodExample: |
  // Using design system components
  import { Button, TextInput, Modal } from "@yourorg/design-system";

  <Button variant="primary" onClick={handleSubmit}>
    Submit
  </Button>
  <TextInput placeholder="Search..." aria-label="Search" />
  <Modal open={isOpen} onClose={handleClose}>...</Modal>
---

Always use design system components instead of raw HTML elements for standard UI patterns. The design system provides accessible, themed, tested primitives for buttons, inputs, modals, cards, tables, navigation, and more.

Raw HTML elements bypass:
- Consistent theming and dark mode support
- Built-in accessibility (ARIA, keyboard, focus management)
- Responsive behavior
- Animation and transition standards
- Test coverage the design system team maintains

When the design system does not have a component for your use case, build with the design system's base primitives (Box, Flex, Stack, Grid, Text) rather than raw HTML. These primitives enforce the token system and provide the foundation layer.

Check `check_design_system` in search mode to find available components before writing any UI code.
