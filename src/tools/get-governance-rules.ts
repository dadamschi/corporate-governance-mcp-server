// ============================================================================
// get_governance_rules — returns the active governance rules for a project,
// merged from base policies + project-level overrides.
//
// This is the primary tool Claude calls at the start of a coding session to
// understand what rules apply to the current project.
// ============================================================================

import { z } from "zod";
import type { PolicyStore } from "../stores/policy-store.js";
import type { ProjectRegistry } from "../stores/project-registry.js";
import type { AuditLogger } from "../stores/audit-logger.js";
import type { PolicyScope } from "../types/index.js";

export const GetGovernanceRulesSchema = {
  project: z.string().describe("Project identifier, e.g. 'billing-service'"),
  scope: z
    .enum(["security", "quality", "architecture", "testing", "all"])
    .optional()
    .default("all")
    .describe("Which rule domain to return. Defaults to all."),
  developer_context: z
    .object({
      file_path: z.string().optional().describe("The file currently being worked on"),
      task_type: z
        .enum(["new-feature", "bug-fix", "refactor", "test", "documentation"])
        .optional()
        .describe("What kind of work is being done"),
    })
    .optional()
    .describe("Optional context about what the developer is doing"),
};

export function handleGetGovernanceRules(
  policyStore: PolicyStore,
  projectRegistry: ProjectRegistry,
  auditLogger: AuditLogger
) {
  return async (args: {
    project: string;
    scope?: PolicyScope;
    developer_context?: { file_path?: string; task_type?: string };
  }) => {
    const scope = args.scope ?? "all";

    // Look up project-specific overrides
    const project = projectRegistry.getProject(args.project);
    const overrides = project?.ruleOverrides;

    // Resolve rules (base + overrides)
    const resolved = policyStore.getRules(scope, overrides);

    // Format as markdown instructions
    const markdown = policyStore.formatAsMarkdown(resolved, {
      filePath: args.developer_context?.file_path,
      taskType: args.developer_context?.task_type,
    });

    // Audit trail
    auditLogger.logRulesRequested(
      args.project,
      scope,
      resolved.rules.length,
      resolved.appliedOverrides
    );

    return {
      content: [
        {
          type: "text" as const,
          text: markdown,
        },
      ],
    };
  };
}
