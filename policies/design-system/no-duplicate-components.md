---
id: design-system/no-duplicate-components
name: No Duplicate Components
scope: architecture
severity: error
overridable: true
badExample: |
  // Creating a new UserCard component when ProfileCard already exists
  // in @yourorg/design-system with the same layout and purpose
  export function UserCard({ name, avatar, role }: UserCardProps) {
    return (
      <div className="custom-card">
        <img src={avatar} />
        <h3>{name}</h3>
        <span>{role}</span>
      </div>
    );
  }
goodExample: |
  // Composing with the existing design system component
  import { ProfileCard } from "@yourorg/design-system";

  export function TeamMember({ user }: TeamMemberProps) {
    return (
      <ProfileCard
        name={user.name}
        avatar={user.avatar}
        subtitle={user.role}
        variant="compact"
      />
    );
  }
---

Before creating any new UI component, search the design system for existing components that serve the same purpose. Use `check_design_system` in search mode with a description of what the component should do.

The design system exists to eliminate redundancy. Creating a component that duplicates existing functionality:

1. Fragments the visual language — users see inconsistent versions of the same pattern
2. Doubles maintenance — bug fixes and design updates must be applied in multiple places
3. Confuses other developers — they don't know which component to use
4. Wastes the design system team's investment in accessible, tested, themed components

If no existing component matches, verify with the design system team before building. New shared components should be contributed to the design system package, not built as project-local one-offs.

Exceptions are allowed with governance approval for genuinely unique project-specific UI that will never be reused. The exception must explain why existing components cannot be extended or composed.
