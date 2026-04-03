import { describe, it, expect } from "vitest";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { readFileSync, readdirSync, existsSync } from "node:fs";
import matter from "gray-matter";

const __dirname = dirname(fileURLToPath(import.meta.url));
const rootDir = join(__dirname, "../../..");

describe("Data Integrity", () => {
  describe("Policy files", () => {
    it("all policy IDs are unique", () => {
      const policyDirs = ["base", "security", "testing", "design-system", "quality", "architecture"];
      const seenIds = new Set<string>();
      const duplicates: string[] = [];

      for (const policyDir of policyDirs) {
        const dir = join(rootDir, "policies", policyDir);
        if (!existsSync(dir)) continue;

        const files = readdirSync(dir).filter((f) => f.endsWith(".md"));
        for (const file of files) {
          const content = readFileSync(join(dir, file), "utf-8");
          const { data } = matter(content);
          const id = data.id as string;

          if (seenIds.has(id)) {
            duplicates.push(id);
          }
          seenIds.add(id);
        }
      }

      expect(duplicates).toHaveLength(0);
    });

    it("all policies have required frontmatter fields", () => {
      const policyDirs = ["base", "security", "testing", "design-system", "quality", "architecture"];
      const missingFields: string[] = [];

      for (const policyDir of policyDirs) {
        const dir = join(rootDir, "policies", policyDir);
        if (!existsSync(dir)) continue;

        const files = readdirSync(dir).filter((f) => f.endsWith(".md"));
        for (const file of files) {
          const content = readFileSync(join(dir, file), "utf-8");
          const { data } = matter(content);

          const required = ["id", "name", "scope", "severity", "overridable"];
          for (const field of required) {
            if (!(field in data)) {
              missingFields.push(`${file} missing ${field}`);
            }
          }
        }
      }

      expect(missingFields).toHaveLength(0);
    });
  });

  describe("Skill files", () => {
    it("all skill IDs are unique", () => {
      const skillsDir = join(rootDir, "skills");
      const seenIds = new Set<string>();
      const duplicates: string[] = [];

      function walkSkills(dir: string) {
        if (!existsSync(dir)) return;

        const entries = readdirSync(dir, { withFileTypes: true });
        for (const entry of entries) {
          const fullPath = join(dir, entry.name);
          if (entry.isDirectory()) {
            walkSkills(fullPath);
          } else if (entry.name.endsWith(".md")) {
            const content = readFileSync(fullPath, "utf-8");
            const { data } = matter(content);
            const id = data.id as string;

            if (seenIds.has(id)) {
              duplicates.push(id);
            }
            seenIds.add(id);
          }
        }
      }

      walkSkills(skillsDir);
      expect(duplicates).toHaveLength(0);
    });

    it("all skills have required frontmatter fields", () => {
      const skillsDir = join(rootDir, "skills");
      const missingFields: string[] = [];

      function walkSkills(dir: string) {
        if (!existsSync(dir)) return;

        const entries = readdirSync(dir, { withFileTypes: true });
        for (const entry of entries) {
          const fullPath = join(dir, entry.name);
          if (entry.isDirectory()) {
            walkSkills(fullPath);
          } else if (entry.name.endsWith(".md")) {
            const content = readFileSync(fullPath, "utf-8");
            const { data } = matter(content);

            const required = ["id", "name", "description", "category", "scope", "version"];
            for (const field of required) {
              if (!(field in data)) {
                missingFields.push(`${entry.name} missing ${field}`);
              }
            }
          }
        }
      }

      walkSkills(skillsDir);
      expect(missingFields).toHaveLength(0);
    });
  });

  describe("Project configurations", () => {
    it("no project overrides non-overridable rules", () => {
      const projectsDir = join(rootDir, "projects");
      const violations: string[] = [];

      // Load all policies first to build a map of id -> overridable
      const policyDirs = ["base", "security", "testing", "design-system", "quality", "architecture"];
      const policyMap = new Map<string, boolean>();

      for (const policyDir of policyDirs) {
        const dir = join(rootDir, "policies", policyDir);
        if (!existsSync(dir)) continue;

        const files = readdirSync(dir).filter((f) => f.endsWith(".md"));
        for (const file of files) {
          const content = readFileSync(join(dir, file), "utf-8");
          const { data } = matter(content);
          const id = data.id as string;
          const overridable = data.overridable !== false;
          policyMap.set(id, overridable);
        }
      }

      // Check projects
      if (!existsSync(projectsDir)) return;

      const files = readdirSync(projectsDir).filter((f) => f.endsWith(".json"));
      for (const file of files) {
        const content = readFileSync(join(projectsDir, file), "utf-8");
        const project = JSON.parse(content);
        const projectName = project.name;

        if (project.ruleOverrides) {
          for (const [ruleId, override] of Object.entries(project.ruleOverrides)) {
            const isOverridable = policyMap.get(ruleId as string);
            if (isOverridable === false && override !== undefined) {
              violations.push(
                `Project "${projectName}" attempts to override non-overridable rule "${ruleId}"`
              );
            }
          }
        }
      }

      expect(violations).toHaveLength(0);
    });
  });

  describe("Skills and tools", () => {
    it("all skill suggestedTools reference real tools", () => {
      const validTools = [
        "get_governance_rules",
        "get_security_policies",
        "get_project_context",
        "get_integration_contract",
        "check_dependency",
        "list_skills",
        "get_skill",
        "validate_exception",
        "check_design_system",
        "report_governance_event",
      ];

      const skillsDir = join(rootDir, "skills");
      const invalidReferences: string[] = [];

      function walkSkills(dir: string) {
        if (!existsSync(dir)) return;

        const entries = readdirSync(dir, { withFileTypes: true });
        for (const entry of entries) {
          const fullPath = join(dir, entry.name);
          if (entry.isDirectory()) {
            walkSkills(fullPath);
          } else if (entry.name.endsWith(".md")) {
            const content = readFileSync(fullPath, "utf-8");
            const { data } = matter(content);
            const skillId = data.id as string;

            if (data.suggestedTools && Array.isArray(data.suggestedTools)) {
              for (const tool of data.suggestedTools) {
                if (!validTools.includes(tool as string)) {
                  invalidReferences.push(`Skill "${skillId}" references unknown tool "${tool}"`);
                }
              }
            }
          }
        }
      }

      walkSkills(skillsDir);
      expect(invalidReferences).toHaveLength(0);
    });
  });

  describe("Integration contracts", () => {
    it("all project integration contractPaths point to existing files", () => {
      const projectsDir = join(rootDir, "projects");
      const violations: string[] = [];

      if (!existsSync(projectsDir)) return;

      const files = readdirSync(projectsDir).filter((f) => f.endsWith(".json"));
      for (const file of files) {
        const content = readFileSync(join(projectsDir, file), "utf-8");
        const project = JSON.parse(content);
        const projectName = project.name;

        if (project.integrations && Array.isArray(project.integrations)) {
          for (const integration of project.integrations) {
            if (integration.contractPath) {
              const contractPath = join(rootDir, integration.contractPath);
              if (!existsSync(contractPath)) {
                violations.push(
                  `Project "${projectName}" references missing contract: ${integration.contractPath}`
                );
              }
            }
          }
        }
      }

      expect(violations).toHaveLength(0);
    });
  });

  describe("Dependency policy", () => {
    it("dependency-policy.json is valid and has required fields", () => {
      const policyPath = join(rootDir, "policies", "dependency-policy.json");

      if (!existsSync(policyPath)) {
        // Skip this test if dependency policy doesn't exist
        expect(true).toBe(true);
        return;
      }

      const content = readFileSync(policyPath, "utf-8");
      const policy = JSON.parse(content);

      expect(policy).toHaveProperty("allowList");
      expect(policy).toHaveProperty("blockList");
      expect(policy).toHaveProperty("blockedLicenses");
      expect(policy).toHaveProperty("maxDaysSincePublish");

      expect(Array.isArray(policy.allowList)).toBe(true);
      expect(Array.isArray(policy.blockList)).toBe(true);
      expect(Array.isArray(policy.blockedLicenses)).toBe(true);
      expect(typeof policy.maxDaysSincePublish).toBe("number");
    });
  });
});
