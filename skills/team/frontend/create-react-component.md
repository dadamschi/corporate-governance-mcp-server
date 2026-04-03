---
id: team/frontend/create-react-component
name: Create React Component
description: "Frontend team workflow for creating new React components that follow the team's patterns for composition, state management, accessibility, and testing."
category: coding-workflow
scope: team
teams:
  - frontend
  - design-system
version: "1.0.0"
suggestedTools:
  - get_project_context
  - get_governance_rules
tags:
  - react
  - component
  - frontend
  - ui
---

You are creating a new React component. Follow the frontend team's established patterns.

## Step 1: Gather Context

1. Use `get_project_context` to understand the project's component architecture.
2. Identify the **canonical component example** and read it thoroughly. Your component must follow the same structure.

## Step 2: Plan the Component

Before writing code, clarify with the developer:

- **What does this component render?** Describe the visual output.
- **What data does it need?** Props, context, fetched data.
- **What interactions does it support?** Click, hover, form input, keyboard navigation.
- **Where does it live in the component hierarchy?** Page, feature, shared, primitive.

## Step 3: Define the Component Interface

Start with the TypeScript props interface:

```typescript
// Every component starts with a typed props interface
interface InvoiceCardProps {
  /** The invoice to display */
  invoice: Invoice;
  /** Called when the user clicks "Pay Now" */
  onPayment: (invoiceId: string) => void;
  /** Whether the payment action is currently processing */
  isProcessing?: boolean;
  /** Additional CSS class names */
  className?: string;
}
```

**Rules:**
- Every prop has a JSDoc comment explaining its purpose
- Optional props have sensible defaults
- Callback props are typed with their full signature
- No `any` in props — ever
- Accept `className` for composition (not `style`)

## Step 4: Write the Component

Follow these structural rules:

```typescript
export function InvoiceCard({
  invoice,
  onPayment,
  isProcessing = false,
  className,
}: InvoiceCardProps) {
  // 1. Hooks at the top
  // 2. Derived values / computations
  // 3. Event handlers
  // 4. Render

  return (
    // Semantic HTML with accessibility attributes
  );
}
```

**Rules:**
- Function components only (no class components)
- Named exports (not default exports)
- No business logic in components — call hooks or utilities
- Semantic HTML elements (`<article>`, `<button>`, not `<div onClick>`)
- Every interactive element must be keyboard accessible
- Every image needs alt text; decorative images use `alt=""`
- Loading and error states must be handled visually

## Step 5: Accessibility Checklist

Before finishing the component:

- [ ] Can you tab to every interactive element?
- [ ] Do buttons and links have accessible names (visible text or `aria-label`)?
- [ ] Do form inputs have associated labels?
- [ ] Are `aria-live` regions used for dynamic content updates?
- [ ] Does the component work without color as the only indicator?
- [ ] Is the contrast ratio sufficient (4.5:1 for text)?

## Step 6: Write Tests

Using the team's testing patterns:

```typescript
// Test behavior, not implementation
describe("InvoiceCard", () => {
  it("displays the invoice amount formatted as currency", () => {
    render(<InvoiceCard invoice={mockInvoice} onPayment={vi.fn()} />);
    expect(screen.getByText("$125.00")).toBeInTheDocument();
  });

  it("calls onPayment with invoice ID when Pay Now is clicked", async () => {
    const onPayment = vi.fn();
    render(<InvoiceCard invoice={mockInvoice} onPayment={onPayment} />);
    await userEvent.click(screen.getByRole("button", { name: /pay now/i }));
    expect(onPayment).toHaveBeenCalledWith(mockInvoice.id);
  });

  it("disables the pay button when isProcessing is true", () => {
    render(<InvoiceCard invoice={mockInvoice} onPayment={vi.fn()} isProcessing />);
    expect(screen.getByRole("button", { name: /pay now/i })).toBeDisabled();
  });
});
```

**Rules:**
- Use `screen.getByRole` and accessible queries, not test IDs (unless no accessible alternative exists)
- Test what the user sees and does, not internal state
- Include at least one test for each prop that changes behavior
- Test keyboard interaction for interactive components
