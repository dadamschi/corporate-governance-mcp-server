// ============================================================================
// PolicyStore — loads, merges, and serves governance policies.
//
// Policies live as markdown files with YAML frontmatter in the policies/
// directory. This makes them easy to read, edit, and version-control.
// The store merges base policies with project-level overrides at query time.
// ============================================================================

import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join, basename } from "node:path";
import matter from "gray-matter";
import type {
  PolicyRule,
  PolicyScope,
  PolicySeverity,
  PolicySet,
  ResolvedPolicies,
} from "../types/index.js";

interface PolicyFile {
  id: string;
  scope: PolicyScope;
  severity: PolicySeverity;
  name: string;
  overridable: boolean;
  instruction: string;
  badExample?: string;
  goodExample?: string;
}

export class PolicyStore {
  private basePolicies: Map<string, PolicyRule> = new Map();
  private policyVersion: string = "unknown";
  private lastLoaded: number = 0;
  private readonly cacheTtlMs: number = 30_000; // 30s — reload policies periodically

  constructor(private readonly policiesDir: string) {
    this.loadPolicies();
  }

  /**
   * Returns the resolved policy set for a given project, merging base rules
   * with any project-level overrides.
   */
  getRules(
    scope: PolicyScope,
    projectOverrides?: Record<string, PolicySeverity | "off">
  ): ResolvedPolicies {
    this.refreshIfStale();

    let rules = Array.from(this.basePolicies.values());

    // Filter by scope
    if (scope !== "all") {
      rules = rules.filter((r) => r.scope === scope);
    }

    // Apply project overrides
    const appliedOverrides: string[] = [];
    if (projectOverrides) {
      rules = rules
        .map((rule) => {
          const override = projectOverrides[rule.id];
          if (override === undefined) return rule;

          // Security rules cannot be weakened
          if (!rule.overridable) {
            // Silently ignore attempts to weaken non-overridable rules
            // but allow strengthening (e.g., warning → error)
            if (override === "off") return rule;
            if (override === "warning" && rule.severity === "error") return rule;
          }

          if (override === "off") {
            appliedOverrides.push(`${rule.id}: disabled`);
            return null; // Remove the rule
          }

          appliedOverrides.push(`${rule.id}: ${rule.severity} → ${override}`);
          return { ...rule, severity: override };
        })
        .filter((r): r is PolicyRule => r !== null);
    }

    return {
      rules,
      baseVersion: this.policyVersion,
      appliedOverrides,
    };
  }

  /**
   * Formats resolved policies as markdown instructions for Claude.
   */
  formatAsMarkdown(resolved: ResolvedPolicies, context?: { filePath?: string; taskType?: string }): string {
    const sections: string[] = [];

    sections.push(`# Governance Rules (v${resolved.baseVersion})\n`);

    if (context?.taskType) {
      sections.push(`> Context: You are working on a **${context.taskType}** task.\n`);
    }
    if (context?.filePath) {
      sections.push(`> File context: \`${context.filePath}\`\n`);
    }

    if (resolved.appliedOverrides.length > 0) {
      sections.push(`_Project overrides applied: ${resolved.appliedOverrides.join(", ")}_\n`);
    }

    // Group rules by scope
    const byScope = new Map<PolicyScope, PolicyRule[]>();
    for (const rule of resolved.rules) {
      const group = byScope.get(rule.scope) ?? [];
      group.push(rule);
      byScope.set(rule.scope, group);
    }

    const scopeOrder: PolicyScope[] = ["security", "architecture", "quality", "testing", "design-system"];
    for (const scope of scopeOrder) {
      const rules = byScope.get(scope);
      if (!rules?.length) continue;

      sections.push(`## ${scope.charAt(0).toUpperCase() + scope.slice(1)} Rules\n`);

      // Errors first, then warnings, then info
      const sorted = rules.sort((a, b) => {
        const order: Record<PolicySeverity, number> = { error: 0, warning: 1, info: 2 };
        return order[a.severity] - order[b.severity];
      });

      for (const rule of sorted) {
        const badge = rule.severity === "error" ? "[MUST]" : rule.severity === "warning" ? "[SHOULD]" : "[MAY]";
        sections.push(`### ${badge} ${rule.name}\n`);
        sections.push(rule.instruction);

        if (rule.badExample) {
          sections.push(`\n**Do NOT do this:**\n\`\`\`typescript\n${rule.badExample}\n\`\`\``);
        }
        if (rule.goodExample) {
          sections.push(`\n**Do this instead:**\n\`\`\`typescript\n${rule.goodExample}\n\`\`\``);
        }
        sections.push(""); // blank line
      }
    }

    return sections.join("\n");
  }

  // --- Internal Methods -----------------------------------------------------

  private loadPolicies(): void {
    this.basePolicies.clear();

    const subdirs = ["base", "security", "quality", "architecture", "testing", "design-system"];
    for (const subdir of subdirs) {
      const dir = join(this.policiesDir, subdir);
      if (!existsSync(dir)) continue;

      const files = readdirSync(dir).filter((f) => f.endsWith(".md"));
      for (const file of files) {
        const fullPath = join(dir, file);
        const parsed = this.parsePolicyFile(fullPath, subdir as PolicyScope);
        if (parsed) {
          this.basePolicies.set(parsed.id, parsed);
        }
      }
    }

    // Use the count + timestamp as a simple version
    this.policyVersion = `${this.basePolicies.size}-${new Date().toISOString().slice(0, 10)}`;
    this.lastLoaded = Date.now();
  }

  private parsePolicyFile(filePath: string, defaultScope: PolicyScope): PolicyRule | null {
    try {
      const raw = readFileSync(filePath, "utf-8");
      const { data, content } = matter(raw);

      const fileId = basename(filePath, ".md");
      const scope = (data.scope as PolicyScope) ?? defaultScope;

      return {
        id: data.id ?? `${scope}/${fileId}`,
        name: data.name ?? fileId.replace(/-/g, " "),
        scope,
        severity: (data.severity as PolicySeverity) ?? "error",
        overridable: data.overridable !== false, // default true, except security
        instruction: content.trim(),
        badExample: data.badExample,
        goodExample: data.goodExample,
      };
    } catch (err) {
      console.error(`Failed to parse policy file ${filePath}:`, err);
      return null;
    }
  }

  private refreshIfStale(): void {
    if (Date.now() - this.lastLoaded > this.cacheTtlMs) {
      this.loadPolicies();
    }
  }
}
