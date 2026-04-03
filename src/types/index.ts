// ============================================================================
// Core types for the governance MCP server.
//
// These types define the shape of policies, projects, audit events, and the
// configuration that ties them together. Everything is designed to start as
// flat files and migrate to a database later without changing the interfaces.
// ============================================================================

// --- Policy Types -----------------------------------------------------------

export type PolicyScope = "security" | "quality" | "architecture" | "testing" | "design-system" | "all";
export type PolicySeverity = "error" | "warning" | "info";

export interface PolicyRule {
  /** Unique rule identifier, e.g. "security/no-hardcoded-secrets" */
  id: string;
  /** Human-readable name */
  name: string;
  /** Which governance domain this rule belongs to */
  scope: PolicyScope;
  /** Whether violations block merges or just warn */
  severity: PolicySeverity;
  /** The instruction text that gets sent to Claude */
  instruction: string;
  /** Whether this rule can be overridden by project-level config */
  overridable: boolean;
  /** Optional: example of what violates this rule */
  badExample?: string;
  /** Optional: example of the correct approach */
  goodExample?: string;
}

export interface PolicySet {
  /** Version of this policy set (for audit trail) */
  version: string;
  /** When this policy set was last updated */
  updatedAt: string;
  /** The rules in this set */
  rules: PolicyRule[];
}

export interface ResolvedPolicies {
  /** The merged rules after applying project overrides */
  rules: PolicyRule[];
  /** Which policy version was used */
  baseVersion: string;
  /** Which project overrides were applied (if any) */
  appliedOverrides: string[];
}

// --- Project Types ----------------------------------------------------------

export interface ProjectConfig {
  /** Project identifier, e.g. "billing-service" */
  name: string;
  /** Human-readable description */
  description: string;
  /** Project type determines which rule presets apply */
  type: "api-service" | "frontend-app" | "shared-library" | "cli-tool" | "monorepo";
  /** Which team owns this project */
  team: string;
  /** Tech stack details */
  stack: {
    runtime: string;
    framework: string;
    database?: string;
    testFramework: string;
  };
  /** Architecture description — fed to Claude as context */
  architecture: {
    overview: string;
    directoryStructure: string;
    /** Architectural and domain rules for this project — constraints Claude must follow */
    rules: string[];
    layerHierarchy?: string[];
  };
  /** Canonical code examples Claude should reference */
  canonicalExamples: CanonicalExample[];
  /** Project-specific rule overrides */
  ruleOverrides?: Record<string, PolicySeverity | "off">;
  /** Integration points with other services */
  integrations?: IntegrationRef[];
}

export interface CanonicalExample {
  /** What this example demonstrates */
  label: string;
  /** File path to the example */
  path: string;
  /** Why this is the canonical way */
  rationale: string;
}

export interface IntegrationRef {
  /** The service this project integrates with */
  serviceName: string;
  /** How they communicate */
  protocol: "rest" | "grpc" | "graphql" | "events" | "sdk";
  /** Where the contract/docs live */
  contractPath?: string;
}

// --- Integration Contract Types ---------------------------------------------

export interface IntegrationContract {
  /** Service name */
  service: string;
  /** API version */
  version: string;
  /** Base URL pattern */
  baseUrl: string;
  /** Authentication requirements */
  auth: {
    type: "bearer" | "api-key" | "oauth" | "internal-mtls";
    details: string;
  };
  /** Available endpoints */
  endpoints: EndpointContract[];
  /** Shared data models */
  models: ModelDefinition[];
  /** Error code reference */
  errorCodes: ErrorCodeRef[];
}

export interface EndpointContract {
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  path: string;
  description: string;
  requestBody?: string;
  responseBody?: string;
  errorResponses?: string[];
}

export interface ModelDefinition {
  name: string;
  description: string;
  schema: string;
}

export interface ErrorCodeRef {
  code: string;
  httpStatus: number;
  description: string;
}

// --- Dependency Check Types -------------------------------------------------

export type DependencyCheckScope = "security" | "license" | "approved_list" | "maintenance";

export interface DependencyPolicy {
  /** Packages that are pre-approved */
  allowList: string[];
  /** Packages that are always blocked */
  blockList: string[];
  /** Blocked licenses */
  blockedLicenses: string[];
  /** Minimum maintenance threshold (days since last publish) */
  maxDaysSincePublish: number;
}

export interface DependencyCheckResult {
  package: string;
  version: string;
  allowed: boolean;
  findings: DependencyFinding[];
}

export interface DependencyFinding {
  check: DependencyCheckScope;
  status: "pass" | "fail" | "warn" | "unknown";
  message: string;
}

// --- Skill Types ------------------------------------------------------------

export type SkillCategory = "coding-workflow" | "review-audit" | "onboarding" | "custom";
export type SkillScope = "org" | "team" | "project";

export interface Skill {
  /** Unique skill identifier, e.g. "org/create-api-endpoint" */
  id: string;
  /** Human-readable name */
  name: string;
  /** What this skill does */
  description: string;
  /** Which category this skill belongs to */
  category: SkillCategory;
  /** Who can access this skill */
  scope: SkillScope;
  /** If team-scoped, which team(s) can access it */
  teams?: string[];
  /** If project-scoped, which project(s) can access it */
  projects?: string[];
  /** Version string for tracking updates */
  version: string;
  /** The full instruction set delivered to Claude */
  instructions: string;
  /** MCP tools this skill recommends Claude use (informational, not enforced) */
  suggestedTools?: string[];
  /** Tags for search/filtering */
  tags?: string[];
}

export interface SkillQuery {
  /** Filter by scope tier */
  scope?: SkillScope;
  /** Filter by category */
  category?: SkillCategory;
  /** Filter by team membership */
  team?: string;
  /** Filter by project */
  project?: string;
  /** Free-text search across name, description, tags */
  search?: string;
}

// --- Design System Types ----------------------------------------------------

export type TokenCategory = "color" | "spacing" | "typography" | "elevation" | "border-radius" | "breakpoint" | "animation" | "z-index";

export interface DesignToken {
  /** Token name, e.g. "color.primary.500" */
  name: string;
  /** Which category this token belongs to */
  category: TokenCategory;
  /** The resolved value, e.g. "#3B82F6" or "16px" */
  value: string;
  /** Usage guidance */
  description?: string;
  /** Whether this token is deprecated */
  deprecated?: boolean;
  /** Replacement token if deprecated */
  replacedBy?: string;
}

export interface ComponentProp {
  /** Prop name */
  name: string;
  /** TypeScript type signature, e.g. "'sm' | 'md' | 'lg'" */
  type: string;
  /** Whether this prop is required */
  required: boolean;
  /** Default value if optional */
  defaultValue?: string;
  /** What this prop controls */
  description: string;
}

export interface ComponentVariant {
  /** Variant name, e.g. "primary", "destructive" */
  name: string;
  /** When to use this variant */
  description: string;
}

export interface DesignComponent {
  /** Unique component identifier, e.g. "Button", "DataTable" */
  name: string;
  /** Which package exports this component */
  package: string;
  /** Import path, e.g. "@yourorg/design-system/components/Button" */
  importPath: string;
  /** Component version (follows the design system package version) */
  version: string;
  /** Short description of what this component does */
  description: string;
  /** Detailed usage guidance — when to use, when not to */
  usageGuidance: string;
  /** Component props API */
  props: ComponentProp[];
  /** Available visual variants */
  variants: ComponentVariant[];
  /** Semantic keywords for fuzzy matching, e.g. ["action", "click", "submit"] */
  keywords: string[];
  /** Component category for grouping */
  category: "layout" | "navigation" | "data-display" | "data-input" | "feedback" | "overlay" | "utility";
  /** Accessibility requirements specific to this component */
  a11y?: string[];
  /** Composition notes — how this component works with others */
  compositionNotes?: string;
  /** Whether this component is deprecated */
  deprecated?: boolean;
  /** Replacement component if deprecated */
  replacedBy?: string;
}

export interface DesignStandards {
  /** Naming conventions for component props */
  propNamingConventions: Record<string, string>;
  /** Required accessibility patterns */
  a11yRequirements: string[];
  /** Composition patterns — how components should be assembled */
  compositionPatterns: string[];
  /** Anti-patterns — things to reject */
  antiPatterns: string[];
  /** Responsive breakpoint scale */
  breakpoints: Record<string, string>;
  /** Spacing scale values */
  spacingScale: Record<string, string>;
}

export interface DesignSystemRegistry {
  /** Design system package name */
  packageName: string;
  /** Current package version */
  version: string;
  /** When this registry was last generated */
  generatedAt: string;
  /** All exported components */
  components: DesignComponent[];
  /** Design tokens */
  tokens: DesignToken[];
  /** Org-wide design standards */
  standards: DesignStandards;
}

export interface ComponentSearchResult {
  /** The matched component */
  component: DesignComponent;
  /** Why this was matched — which keywords/fields hit */
  matchReason: string;
  /** Relevance score (0-100) */
  relevance: number;
}

export interface DesignComplianceResult {
  /** Overall pass/fail */
  compliant: boolean;
  /** Individual check results */
  checks: DesignComplianceCheck[];
}

export interface DesignComplianceCheck {
  /** What was checked */
  rule: string;
  /** pass, fail, or warn */
  status: "pass" | "fail" | "warn";
  /** Explanation */
  message: string;
  /** Suggested fix if failing */
  suggestion?: string;
}

// --- Audit Types ------------------------------------------------------------

export type AuditEventType =
  | "rules_requested"
  | "project_context_requested"
  | "integration_contract_requested"
  | "code_validated"
  | "dependency_checked"
  | "security_flag"
  | "rule_overridden"
  | "skill_requested"
  | "skill_listed"
  | "design_system_checked"
  | "component_search";

export interface AuditEvent {
  /** Unique event ID */
  id: string;
  /** ISO timestamp */
  timestamp: string;
  /** What happened */
  eventType: AuditEventType;
  /** Which project this relates to */
  project?: string;
  /** Additional structured data */
  details: Record<string, unknown>;
}

// --- Server Configuration ---------------------------------------------------

export interface ServerConfig {
  /** Directory containing base policy files */
  policiesDir: string;
  /** Directory containing project configuration files */
  projectsDir: string;
  /** Directory containing integration contracts */
  contractsDir: string;
  /** Directory containing skill definitions */
  skillsDir: string;
  /** Path to the design system component registry */
  designSystemRegistryPath: string;
  /** Dependency policy file path */
  dependencyPolicyPath: string;
  /** Audit log destination */
  auditLogPath: string;
  /** Transport mode */
  transport: "stdio" | "sse";
  /** Port for SSE transport */
  port: number;
}
