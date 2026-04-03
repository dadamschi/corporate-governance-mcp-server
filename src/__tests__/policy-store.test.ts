import { describe, it, expect, beforeEach } from "vitest";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { PolicyStore } from "../stores/policy-store.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const fixtureDir = join(__dirname, "fixtures", "policies");

describe("PolicyStore", () => {
  let store: PolicyStore;

  beforeEach(() => {
    store = new PolicyStore(fixtureDir);
  });

  describe("Loading", () => {
    it("loads all 3 policies from fixture dir", () => {
      const allRules = store.getRules("all");
      expect(allRules.rules).toHaveLength(3);
      expect(allRules.rules.map((r) => r.id)).toContain("security/no-hardcoded-secrets");
      expect(allRules.rules.map((r) => r.id)).toContain("quality/no-ai-slop");
      expect(allRules.rules.map((r) => r.id)).toContain("design-system/use-design-tokens");
    });
  });

  describe("Scope filtering", () => {
    it("getRules('security') returns only security rules", () => {
      const rules = store.getRules("security");
      expect(rules.rules).toHaveLength(1);
      expect(rules.rules[0].id).toBe("security/no-hardcoded-secrets");
      expect(rules.rules[0].scope).toBe("security");
    });

    it("getRules('quality') returns only quality rules", () => {
      const rules = store.getRules("quality");
      expect(rules.rules).toHaveLength(1);
      expect(rules.rules[0].id).toBe("quality/no-ai-slop");
      expect(rules.rules[0].scope).toBe("quality");
    });

    it("getRules('design-system') returns only design-system rules", () => {
      const rules = store.getRules("design-system");
      expect(rules.rules).toHaveLength(1);
      expect(rules.rules[0].id).toBe("design-system/use-design-tokens");
      expect(rules.rules[0].scope).toBe("design-system");
    });

    it("getRules('all') returns all rules", () => {
      const rules = store.getRules("all");
      expect(rules.rules).toHaveLength(3);
    });
  });

  describe("Overridable rules", () => {
    it("can be overridden to a different severity", () => {
      const rules = store.getRules("all", { "quality/no-ai-slop": "warning" });
      const rule = rules.rules.find((r) => r.id === "quality/no-ai-slop");
      expect(rule?.severity).toBe("warning");
      expect(rules.appliedOverrides).toContain("quality/no-ai-slop: error → warning");
    });

    it("can be disabled (set to 'off')", () => {
      const rules = store.getRules("all", { "quality/no-ai-slop": "off" });
      const rule = rules.rules.find((r) => r.id === "quality/no-ai-slop");
      expect(rule).toBeUndefined();
      expect(rules.appliedOverrides).toContain("quality/no-ai-slop: disabled");
    });

    it("include the rule in appliedOverrides when overridden", () => {
      const rules = store.getRules("all", { "quality/no-ai-slop": "info" });
      expect(rules.appliedOverrides).toContain("quality/no-ai-slop: error → info");
    });
  });

  describe("Non-overridable rules", () => {
    it("cannot be disabled with 'off'", () => {
      const rules = store.getRules("all", { "security/no-hardcoded-secrets": "off" });
      const rule = rules.rules.find((r) => r.id === "security/no-hardcoded-secrets");
      expect(rule).toBeDefined();
      expect(rule?.severity).toBe("error");
      expect(rules.appliedOverrides).not.toContain("security/no-hardcoded-secrets: disabled");
    });

    it("cannot be downgraded to a lower severity", () => {
      const rules = store.getRules("all", { "security/no-hardcoded-secrets": "warning" });
      const rule = rules.rules.find((r) => r.id === "security/no-hardcoded-secrets");
      expect(rule?.severity).toBe("error");
      expect(rules.appliedOverrides).not.toContain("security/no-hardcoded-secrets");
    });

    it("enforce design-system/use-design-tokens as non-overridable", () => {
      const rules = store.getRules("all", { "design-system/use-design-tokens": "off" });
      const rule = rules.rules.find((r) => r.id === "design-system/use-design-tokens");
      expect(rule).toBeDefined();
      expect(rule?.severity).toBe("error");
    });
  });

  describe("formatAsMarkdown", () => {
    it("includes rule content in output", () => {
      const rules = store.getRules("all");
      const markdown = store.formatAsMarkdown(rules);
      expect(markdown).toContain("No Hardcoded Secrets");
      expect(markdown).toContain("Never hardcode secrets");
    });

    it("includes rule examples when present", () => {
      const rules = store.getRules("security");
      const markdown = store.formatAsMarkdown(rules);
      expect(markdown).toContain("Do NOT do this");
      expect(markdown).toContain("Do this instead");
      expect(markdown).toContain("API_KEY");
    });

    it("respects context with taskType", () => {
      const rules = store.getRules("all");
      const markdown = store.formatAsMarkdown(rules, { taskType: "frontend development" });
      expect(markdown).toContain("You are working on a **frontend development** task");
    });

    it("respects context with filePath", () => {
      const rules = store.getRules("all");
      const markdown = store.formatAsMarkdown(rules, { filePath: "src/components/Button.tsx" });
      expect(markdown).toContain("File context: `src/components/Button.tsx`");
    });

    it("includes both taskType and filePath in context", () => {
      const rules = store.getRules("all");
      const markdown = store.formatAsMarkdown(rules, {
        taskType: "refactoring",
        filePath: "src/utils/api.ts",
      });
      expect(markdown).toContain("refactoring");
      expect(markdown).toContain("src/utils/api.ts");
    });

    it("groups rules by scope in order", () => {
      const rules = store.getRules("all");
      const markdown = store.formatAsMarkdown(rules);
      const securityIdx = markdown.indexOf("## Security Rules");
      const qualityIdx = markdown.indexOf("## Quality Rules");
      const designSystemIdx = markdown.indexOf("## Design-system Rules");
      expect(securityIdx).toBeGreaterThan(-1);
      expect(qualityIdx).toBeGreaterThan(securityIdx);
      expect(designSystemIdx).toBeGreaterThan(qualityIdx);
    });

    it("marks severity with badges", () => {
      const rules = store.getRules("all");
      const markdown = store.formatAsMarkdown(rules);
      expect(markdown).toContain("[MUST]");
    });

    it("includes applied overrides in output", () => {
      const rules = store.getRules("all", { "quality/no-ai-slop": "warning" });
      const markdown = store.formatAsMarkdown(rules);
      expect(markdown).toContain("Project overrides applied");
      expect(markdown).toContain("quality/no-ai-slop");
    });
  });

  describe("Edge cases", () => {
    it("handles empty directory gracefully", () => {
      const nonexistentStore = new PolicyStore(join(__dirname, "fixtures", "nonexistent-policies"));
      const rules = nonexistentStore.getRules("all");
      expect(rules.rules).toHaveLength(0);
    });

    it("returns baseVersion with rule count and date", () => {
      const rules = store.getRules("all");
      expect(rules.baseVersion).toMatch(/^\d+-\d{4}-\d{2}-\d{2}$/);
    });

    it("handles multiple overrides at once", () => {
      const rules = store.getRules("all", {
        "quality/no-ai-slop": "warning",
      });
      expect(rules.appliedOverrides).toHaveLength(1);
      expect(rules.rules).toHaveLength(3); // All 3 rules still present
    });

    it("ignores overrides for non-existent rules", () => {
      const rules = store.getRules("all", {
        "nonexistent/rule": "warning" as any,
        "quality/no-ai-slop": "info",
      });
      // Should not crash, should apply valid override
      const rule = rules.rules.find((r) => r.id === "quality/no-ai-slop");
      expect(rule?.severity).toBe("info");
    });
  });

  describe("Policy rule details", () => {
    it("loads security rule with correct metadata", () => {
      const rules = store.getRules("security");
      const rule = rules.rules[0];
      expect(rule.id).toBe("security/no-hardcoded-secrets");
      expect(rule.name).toBe("No Hardcoded Secrets");
      expect(rule.scope).toBe("security");
      expect(rule.severity).toBe("error");
      expect(rule.overridable).toBe(false);
    });

    it("loads quality rule with correct metadata", () => {
      const rules = store.getRules("quality");
      const rule = rules.rules[0];
      expect(rule.id).toBe("quality/no-ai-slop");
      expect(rule.name).toBe("No AI Slop");
      expect(rule.scope).toBe("quality");
      expect(rule.severity).toBe("error");
      expect(rule.overridable).toBe(true);
    });

    it("loads design-system rule with correct metadata", () => {
      const rules = store.getRules("design-system");
      const rule = rules.rules[0];
      expect(rule.id).toBe("design-system/use-design-tokens");
      expect(rule.name).toBe("Use Design Tokens");
      expect(rule.scope).toBe("design-system");
      expect(rule.severity).toBe("error");
      expect(rule.overridable).toBe(false);
    });
  });
});
