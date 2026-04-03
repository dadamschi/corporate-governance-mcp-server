---
id: design-system/component-accessibility
name: Component Accessibility Requirements
scope: quality
severity: error
overridable: false
badExample: |
  // Missing aria labels, using div for interactive element, no keyboard handling
  export function DropdownMenu({ items, onSelect }) {
    const [open, setOpen] = useState(false);
    return (
      <div>
        <div onClick={() => setOpen(!open)}>Menu</div>
        {open && (
          <div>
            {items.map(item => (
              <div onClick={() => onSelect(item)}>{item.label}</div>
            ))}
          </div>
        )}
      </div>
    );
  }
goodExample: |
  // Proper ARIA, semantic elements, keyboard navigation
  export function DropdownMenu({ items, onSelect, label }: DropdownMenuProps) {
    const [open, setOpen] = useState(false);
    const [activeIndex, setActiveIndex] = useState(-1);

    return (
      <div role="combobox" aria-expanded={open} aria-haspopup="listbox">
        <button
          aria-label={label}
          onClick={() => setOpen(!open)}
          onKeyDown={handleKeyDown}
        >
          {label}
        </button>
        {open && (
          <ul role="listbox" aria-label={`${label} options`}>
            {items.map((item, i) => (
              <li
                key={item.id}
                role="option"
                aria-selected={i === activeIndex}
                onClick={() => onSelect(item)}
                tabIndex={0}
              >
                {item.label}
              </li>
            ))}
          </ul>
        )}
      </div>
    );
  }
---

All UI components must meet WCAG 2.1 AA accessibility standards. This is non-overridable because accessibility is both a legal requirement and a core organizational value.

Every component must include:

1. **ARIA attributes**: All interactive elements must have appropriate `role`, `aria-label`, `aria-expanded`, `aria-selected`, `aria-describedby`, etc.
2. **Keyboard navigation**: All interactive components must be fully operable via keyboard. Focus management must be intentional — no focus traps, logical tab order, visible focus indicators.
3. **Semantic HTML**: Use `<button>` for actions, `<a>` for navigation, `<input>` for form fields. Never use `<div>` or `<span>` with click handlers as interactive elements.
4. **Color contrast**: Text must meet 4.5:1 contrast ratio (3:1 for large text). Use design tokens which have been validated for contrast.
5. **Screen reader support**: Content must be meaningful when read aloud. Decorative images use `aria-hidden="true"`. Icons that convey meaning have accessible labels.
6. **Motion preferences**: Respect `prefers-reduced-motion`. Animations must be disableable.

Use the design system's accessible primitives as building blocks — they handle focus management, ARIA patterns, and keyboard interactions correctly.
