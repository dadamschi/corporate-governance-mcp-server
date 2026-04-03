// ============================================================================
// get_security_policies — returns the current security policies as a
// standalone reference.
//
// Unlike get_governance_rules (which returns all rules filtered by scope),
// this tool returns a focused, security-only view that's formatted
// specifically for security-sensitive work. Useful when Claude is reviewing
// code for security issues or when a developer asks about security standards.
// ============================================================================

import { z } from "zod";
import type { PolicyStore } from "../stores/policy-store.js";
import type { AuditLogger } from "../stores/audit-logger.js";

export const GetSecurityPoliciesSchema = {
  project: z.string().optional().describe("Optional project for project-specific security rules"),
};

export function handleGetSecurityPolicies(
  policyStore: PolicyStore,
  auditLogger: AuditLogger
) {
  return async (args: { project?: string }) => {
    const resolved = policyStore.getRules("security");

    const lines: string[] = [];
    lines.push("# Security Policies\n");
    lines.push("These rules are **non-negotiable**. They cannot be overridden by project configuration.\n");

    // Group by severity
    const errors = resolved.rules.filter((r) => r.severity === "error");
    const warnings = resolved.rules.filter((r) => r.severity === "warning");

    if (errors.length > 0) {
      lines.push("## Hard Requirements (violations block merges)\n");
      for (const rule of errors) {
        lines.push(`### ${rule.name}\n`);
        lines.push(rule.instruction);
        if (rule.badExample) {
          lines.push(`\n**Violation example:**\n\`\`\`typescript\n${rule.badExample}\n\`\`\``);
        }
        if (rule.goodExample) {
          lines.push(`\n**Correct approach:**\n\`\`\`typescript\n${rule.goodExample}\n\`\`\``);
        }
        lines.push("");
      }
    }

    if (warnings.length > 0) {
      lines.push("## Advisories (flagged for review)\n");
      for (const rule of warnings) {
        lines.push(`### ${rule.name}\n`);
        lines.push(rule.instruction);
        lines.push("");
      }
    }

    auditLogger.log("rules_requested", { scope: "security", source: "get_security_policies" }, args.project);

    return {
      content: [
        {
          type: "text" as const,
          text: lines.join("\n"),
        },
      ],
    };
  };
}
