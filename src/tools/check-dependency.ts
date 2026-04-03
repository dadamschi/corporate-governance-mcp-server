// ============================================================================
// check_dependency — validates a package against organizational policies
// before Claude installs it.
//
// Checks against: approved/blocked lists, known vulnerabilities (via npm
// audit data), license compatibility, and maintenance status. This prevents
// Claude from casually adding problematic dependencies.
// ============================================================================

import { z } from "zod";
import { readFileSync, existsSync } from "node:fs";
import type { AuditLogger } from "../stores/audit-logger.js";
import type { DependencyPolicy, DependencyCheckResult, DependencyFinding } from "../types/index.js";

export const CheckDependencySchema = {
  package_name: z.string().describe("npm package name, e.g. 'lodash'"),
  version: z.string().optional().describe("Specific version to check. Defaults to latest."),
  project: z.string().optional().describe("Project context for project-specific policies"),
  checks: z
    .array(z.enum(["security", "license", "approved_list", "maintenance"]))
    .optional()
    .default(["security", "license", "approved_list", "maintenance"])
    .describe("Which checks to run"),
};

export function handleCheckDependency(
  dependencyPolicyPath: string,
  auditLogger: AuditLogger
) {
  return async (args: {
    package_name: string;
    version?: string;
    project?: string;
    checks?: string[];
  }) => {
    const checks = args.checks ?? ["security", "license", "approved_list", "maintenance"];
    const policy = loadDependencyPolicy(dependencyPolicyPath);

    if (!policy) {
      return {
        content: [
          {
            type: "text" as const,
            text: "Dependency policy file not found. Contact the platform team to configure dependency governance.",
          },
        ],
        isError: true,
      };
    }

    const findings: DependencyFinding[] = [];

    // Check 1: Approved/blocked list
    if (checks.includes("approved_list")) {
      if (policy.blockList.includes(args.package_name)) {
        findings.push({
          check: "approved_list",
          status: "fail",
          message: `"${args.package_name}" is on the organizational block list. This package is not permitted. Check the governance docs for approved alternatives.`,
        });
      } else if (policy.allowList.includes(args.package_name)) {
        findings.push({
          check: "approved_list",
          status: "pass",
          message: `"${args.package_name}" is on the approved list.`,
        });
      } else {
        findings.push({
          check: "approved_list",
          status: "warn",
          message: `"${args.package_name}" is not on the approved list. It may be used, but the developer should verify it meets organizational standards and consider adding it to the approved list via a governance PR.`,
        });
      }
    }

    // Check 2: Security (basic — in production, integrate with npm audit API or Snyk)
    if (checks.includes("security")) {
      // Placeholder: in a real implementation, call npm audit or a vulnerability database
      findings.push({
        check: "security",
        status: "unknown",
        message: `Security check for "${args.package_name}@${args.version ?? "latest"}" — run \`npm audit\` after installation to verify. (Automated vulnerability database integration is on the Phase 4 roadmap.)`,
      });
    }

    // Check 3: License
    if (checks.includes("license")) {
      // Placeholder: in production, query the npm registry for license info
      findings.push({
        check: "license",
        status: "unknown",
        message: `License check for "${args.package_name}" — verify the package license is compatible with your organization's policies. Blocked licenses: ${policy.blockedLicenses.join(", ")}.`,
      });
    }

    // Check 4: Maintenance
    if (checks.includes("maintenance")) {
      findings.push({
        check: "maintenance",
        status: "unknown",
        message: `Maintenance check — verify the package has been updated within the last ${policy.maxDaysSincePublish} days. Unmaintained packages are a security risk.`,
      });
    }

    const allowed = !findings.some((f) => f.status === "fail");

    const result: DependencyCheckResult = {
      package: args.package_name,
      version: args.version ?? "latest",
      allowed,
      findings,
    };

    auditLogger.logDependencyChecked(
      args.package_name,
      args.version ?? "latest",
      allowed,
      args.project
    );

    // Format as readable markdown
    const lines: string[] = [];
    lines.push(`# Dependency Check: ${args.package_name}@${args.version ?? "latest"}\n`);
    lines.push(`**Allowed:** ${allowed ? "Yes" : "No — blocked by policy"}\n`);

    for (const finding of findings) {
      const icon =
        finding.status === "pass" ? "PASS" :
        finding.status === "fail" ? "FAIL" :
        finding.status === "warn" ? "WARN" : "INFO";
      lines.push(`**[${icon}] ${finding.check}**: ${finding.message}`);
    }

    if (!allowed) {
      lines.push(
        "\n_This package cannot be installed. Ask the developer to choose an approved alternative or submit a governance exception request._"
      );
    }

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

function loadDependencyPolicy(path: string): DependencyPolicy | null {
  if (!existsSync(path)) return null;
  try {
    return JSON.parse(readFileSync(path, "utf-8"));
  } catch {
    return null;
  }
}
