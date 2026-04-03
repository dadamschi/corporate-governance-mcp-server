// ============================================================================
// check_design_system — validates proposed components against the design
// system registry.
//
// Two modes:
//   1. "search" — find existing components that match a purpose/description,
//      preventing duplicate component creation
//   2. "validate" — check a proposed component against design standards
//      (token usage, prop naming, accessibility, anti-patterns)
//
// The design system team maintains the component registry as a build artifact.
// This tool queries it at development time so Claude can catch violations
// before code is written rather than during review.
// ============================================================================

import { z } from "zod";
import type { ComponentRegistry } from "../stores/component-registry.js";
import type { AuditLogger } from "../stores/audit-logger.js";

export const CheckDesignSystemSchema = {
  mode: z
    .enum(["search", "validate"])
    .describe(
      "Mode: 'search' finds existing components matching a description (use before creating new components). " +
      "'validate' checks a proposed component against design standards."
    ),
  // Search mode parameters
  query: z
    .string()
    .optional()
    .describe("For search mode: describe what the component should do, e.g. 'card that displays user profile info'"),
  category: z
    .enum(["layout", "navigation", "data-display", "data-input", "feedback", "overlay", "utility"])
    .optional()
    .describe("Filter by component category"),
  // Validate mode parameters
  component_name: z
    .string()
    .optional()
    .describe("For validate mode: the proposed component name"),
  description: z
    .string()
    .optional()
    .describe("For validate mode: what the component does"),
  props: z
    .array(
      z.object({
        name: z.string(),
        type: z.string(),
      })
    )
    .optional()
    .describe("For validate mode: proposed prop names and types"),
  color_values: z
    .array(z.string())
    .optional()
    .describe("For validate mode: any color values used (hex, rgb, etc.)"),
  spacing_values: z
    .array(z.string())
    .optional()
    .describe("For validate mode: any spacing values used (px, rem, etc.)"),
  has_accessibility: z
    .boolean()
    .optional()
    .describe("For validate mode: whether the component includes a11y attributes (aria-*, role, etc.)"),
  uses_tokens: z
    .boolean()
    .optional()
    .describe("For validate mode: whether the component uses design tokens for styling"),
  // Common parameters
  project: z.string().optional().describe("Project context"),
};

export function handleCheckDesignSystem(
  componentRegistry: ComponentRegistry,
  auditLogger: AuditLogger
) {
  return async (args: {
    mode: "search" | "validate";
    query?: string;
    category?: string;
    component_name?: string;
    description?: string;
    props?: Array<{ name: string; type: string }>;
    color_values?: string[];
    spacing_values?: string[];
    has_accessibility?: boolean;
    uses_tokens?: boolean;
    project?: string;
  }) => {
    if (!componentRegistry.isAvailable()) {
      return {
        content: [
          {
            type: "text" as const,
            text:
              "Design system registry not found. The design system team needs to generate a " +
              "`component-registry.json` file as part of their build pipeline. See the design " +
              "system governance documentation for setup instructions.\n\n" +
              "In the meantime, check with the design system team directly before creating " +
              "new components.",
          },
        ],
        isError: true,
      };
    }

    const metadata = componentRegistry.getMetadata()!;

    if (args.mode === "search") {
      return handleSearch(args, metadata, componentRegistry, auditLogger);
    } else {
      return handleValidate(args, metadata, componentRegistry, auditLogger);
    }
  };
}

function handleSearch(
  args: {
    query?: string;
    category?: string;
    project?: string;
  },
  metadata: { packageName: string; version: string; componentCount: number },
  registry: ComponentRegistry,
  auditLogger: AuditLogger
) {
  if (!args.query) {
    return {
      content: [
        {
          type: "text" as const,
          text: "Search mode requires a `query` parameter describing what the component should do.",
        },
      ],
      isError: true,
    };
  }

  const results = registry.searchComponents(args.query, args.category);

  auditLogger.log(
    "component_search",
    {
      query: args.query,
      category: args.category,
      resultCount: results.length,
      topMatches: results.slice(0, 3).map((r) => ({
        name: r.component.name,
        relevance: r.relevance,
      })),
      registryVersion: metadata.version,
    },
    args.project
  );

  const lines: string[] = [];
  lines.push(`# Design System Component Search\n`);
  lines.push(`**Registry:** ${metadata.packageName}@${metadata.version} (${metadata.componentCount} components)\n`);
  lines.push(`**Query:** "${args.query}"${args.category ? ` | Category: ${args.category}` : ""}\n`);

  if (results.length === 0) {
    lines.push(
      "No existing components match this description. This appears to be a genuinely new " +
      "component. Before building it:\n\n" +
      "1. Confirm with the design system team that no component is planned for this use case\n" +
      "2. Run `check_design_system` in validate mode to ensure your proposed component meets design standards\n" +
      "3. Consider whether this should be contributed back to the design system package"
    );
  } else {
    const strong = results.filter((r) => r.relevance >= 60);
    const moderate = results.filter((r) => r.relevance >= 30 && r.relevance < 60);
    const weak = results.filter((r) => r.relevance < 30);

    if (strong.length > 0) {
      lines.push(
        `**${strong.length} strong match(es) found.** You likely do NOT need a new component. ` +
        `Evaluate whether the existing component(s) below can be used or extended.\n`
      );

      for (const result of strong) {
        lines.push(registry.formatComponentSpec(result.component));
        lines.push(`_Match confidence: ${result.relevance}% — ${result.matchReason}_\n`);
      }
    }

    if (moderate.length > 0) {
      lines.push(`### Partial Matches (${moderate.length})\n`);
      lines.push("These components are related but may not fully cover your use case:\n");
      for (const result of moderate) {
        const c = result.component;
        const badge = c.deprecated ? " [DEPRECATED]" : "";
        lines.push(`- **${c.name}${badge}** (${result.relevance}%) — ${c.description}`);
        lines.push(`  _Match: ${result.matchReason}_`);
      }
      lines.push("");
    }

    if (weak.length > 0 && strong.length === 0) {
      lines.push(`### Weak Matches (${weak.length})\n`);
      for (const result of weak.slice(0, 5)) {
        lines.push(`- **${result.component.name}** (${result.relevance}%) — ${result.component.description}`);
      }
      lines.push("");
    }
  }

  return {
    content: [
      {
        type: "text" as const,
        text: lines.join("\n"),
      },
    ],
  };
}

function handleValidate(
  args: {
    component_name?: string;
    description?: string;
    props?: Array<{ name: string; type: string }>;
    color_values?: string[];
    spacing_values?: string[];
    has_accessibility?: boolean;
    uses_tokens?: boolean;
    project?: string;
  },
  metadata: { packageName: string; version: string },
  registry: ComponentRegistry,
  auditLogger: AuditLogger
) {
  if (!args.component_name || !args.description) {
    return {
      content: [
        {
          type: "text" as const,
          text: "Validate mode requires `component_name` and `description` parameters.",
        },
      ],
      isError: true,
    };
  }

  const result = registry.validateDesignCompliance({
    componentName: args.component_name,
    description: args.description,
    props: args.props,
    usesTokens: args.uses_tokens,
    hasA11y: args.has_accessibility,
    colorValues: args.color_values,
    spacingValues: args.spacing_values,
  });

  auditLogger.log(
    "design_system_checked",
    {
      componentName: args.component_name,
      description: args.description,
      compliant: result.compliant,
      checkResults: result.checks.map((c) => ({
        rule: c.rule,
        status: c.status,
      })),
      registryVersion: metadata.version,
    },
    args.project
  );

  const markdown = registry.formatComplianceResults(result, args.component_name);

  // Prepend registry context
  const header =
    `**Registry:** ${metadata.packageName}@${metadata.version}\n\n`;

  return {
    content: [
      {
        type: "text" as const,
        text: header + markdown,
      },
    ],
  };
}
