import { describe, it, expect, beforeEach } from "vitest";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { SkillStore } from "../stores/skill-store.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const fixturesDir = join(__dirname, "fixtures", "skills");

describe("SkillStore", () => {
  let store: SkillStore;

  beforeEach(() => {
    store = new SkillStore(fixturesDir);
  });

  describe("listSkills", () => {
    it("loads all 3 skills with no filters", () => {
      const skills = store.listSkills();
      expect(skills).toHaveLength(3);
    });

    it("org skills are always visible in listSkills({})", () => {
      const skills = store.listSkills({});
      const orgSkill = skills.find((s) => s.id === "org/test-skill");
      expect(orgSkill).toBeDefined();
      expect(orgSkill?.scope).toBe("org");
    });

    it("team skills are visible without team filter", () => {
      const skills = store.listSkills({});
      const teamSkill = skills.find((s) => s.id === "team/qa/test-qa-skill");
      expect(teamSkill).toBeDefined();
      expect(teamSkill?.scope).toBe("team");
      expect(teamSkill?.teams).toEqual(["qa", "frontend"]);
    });

    it("project skills are visible when project matches", () => {
      const skills = store.listSkills({ project: "test-project" });
      const projectSkill = skills.find((s) => s.id === "project/test-project/project-skill");
      expect(projectSkill).toBeDefined();
      expect(projectSkill?.scope).toBe("project");
    });

    it("project skills are hidden when project doesn't match", () => {
      const skills = store.listSkills({ project: "other-project" });
      const projectSkill = skills.find((s) => s.id === "project/test-project/project-skill");
      expect(projectSkill).toBeUndefined();
    });

    it("project skills still include org and team skills when project is specified", () => {
      const skills = store.listSkills({ project: "test-project" });
      const orgSkill = skills.find((s) => s.scope === "org");
      const teamSkill = skills.find((s) => s.scope === "team");
      expect(orgSkill).toBeDefined();
      expect(teamSkill).toBeDefined();
    });

    it("category filter works", () => {
      const skills = store.listSkills({ category: "review-audit" });
      expect(skills).toHaveLength(1);
      expect(skills[0]?.id).toBe("team/qa/test-qa-skill");
      expect(skills[0]?.category).toBe("review-audit");
    });

    it("scope filter works", () => {
      const skills = store.listSkills({ scope: "org" });
      expect(skills.length).toBeGreaterThan(0);
      expect(skills.every((s) => s.scope === "org")).toBe(true);
    });

    it("free-text search works", () => {
      const skills = store.listSkills({ search: "qa" });
      expect(skills.length).toBeGreaterThan(0);
      const found = skills.find((s) => s.id === "team/qa/test-qa-skill");
      expect(found).toBeDefined();
    });

    it("search is case-insensitive", () => {
      const skillsLower = store.listSkills({ search: "test" });
      const skillsUpper = store.listSkills({ search: "TEST" });
      expect(skillsLower.length).toBe(skillsUpper.length);
    });

    it("search matches tags", () => {
      const skills = store.listSkills({ search: "testing" });
      expect(skills.length).toBeGreaterThan(0);
    });

    it("sort order: org before team before project", () => {
      const skills = store.listSkills();
      const scopes = skills.map((s) => s.scope);

      let lastOrgIndex = -1;
      let firstTeamIndex = -1;
      let firstProjectIndex = -1;

      for (let i = 0; i < scopes.length; i++) {
        if (scopes[i] === "org") lastOrgIndex = i;
        if (scopes[i] === "team" && firstTeamIndex === -1) firstTeamIndex = i;
        if (scopes[i] === "project" && firstProjectIndex === -1) firstProjectIndex = i;
      }

      if (lastOrgIndex !== -1 && firstTeamIndex !== -1) {
        expect(lastOrgIndex).toBeLessThan(firstTeamIndex);
      }
      if (firstTeamIndex !== -1 && firstProjectIndex !== -1) {
        expect(firstTeamIndex).toBeLessThan(firstProjectIndex);
      }
    });
  });

  describe("getSkill", () => {
    it("returns correct skill by id", () => {
      const skill = store.getSkill("org/test-skill");
      expect(skill).toBeDefined();
      expect(skill?.name).toBe("Test Org Skill");
      expect(skill?.description).toContain("org-level skill");
      expect(skill?.version).toBe("1.0.0");
      expect(skill?.id).toBe("org/test-skill");
    });

    it("includes instructions in returned skill", () => {
      const skill = store.getSkill("team/qa/test-qa-skill");
      expect(skill?.instructions).toBeDefined();
      expect(skill?.instructions.length).toBeGreaterThan(0);
    });

    it("returns undefined for nonexistent skill", () => {
      const skill = store.getSkill("nonexistent");
      expect(skill).toBeUndefined();
    });

    it("returns skill with correct tags", () => {
      const skill = store.getSkill("org/test-skill");
      expect(skill?.tags).toEqual(["testing", "org"]);
    });

    it("returns skill with correct category", () => {
      const skill = store.getSkill("org/test-skill");
      expect(skill?.category).toBe("coding-workflow");
    });
  });

  describe("formatSkillInstructions", () => {
    it("includes skill name in formatted output", () => {
      const skill = store.getSkill("org/test-skill");
      expect(skill).toBeDefined();
      const formatted = store.formatSkillInstructions(skill!);
      expect(formatted).toContain("Test Org Skill");
    });

    it("includes category and scope in formatted output", () => {
      const skill = store.getSkill("org/test-skill");
      expect(skill).toBeDefined();
      const formatted = store.formatSkillInstructions(skill!);
      expect(formatted).toContain("coding-workflow");
      expect(formatted).toContain("org");
    });

    it("includes instructions text in formatted output", () => {
      const skill = store.getSkill("org/test-skill");
      expect(skill).toBeDefined();
      const formatted = store.formatSkillInstructions(skill!);
      expect(formatted).toContain(skill!.instructions);
    });

    it("includes suggested tools section when present", () => {
      const skill = store.getSkill("org/test-skill");
      expect(skill).toBeDefined();
      const formatted = store.formatSkillInstructions(skill!);
      expect(formatted).toContain("Recommended Tools");
      expect(formatted).toContain("get_project_context");
    });

    it("includes version in formatted output", () => {
      const skill = store.getSkill("org/test-skill");
      expect(skill).toBeDefined();
      const formatted = store.formatSkillInstructions(skill!);
      expect(formatted).toContain("1.0.0");
    });
  });

  describe("formatSkillList", () => {
    it("shows all skills in list", () => {
      const skills = store.listSkills();
      const formatted = store.formatSkillList(skills);
      expect(formatted).toContain("Test Org Skill");
      expect(formatted).toContain("Test QA Skill");
      expect(formatted).toContain("Test Project Skill");
    });

    it("includes skill count in formatted output", () => {
      const skills = store.listSkills();
      const formatted = store.formatSkillList(skills);
      expect(formatted).toContain(`Available Skills (${skills.length})`);
    });

    it("includes skill ids in formatted output", () => {
      const skills = store.listSkills();
      const formatted = store.formatSkillList(skills);
      expect(formatted).toContain("org/test-skill");
      expect(formatted).toContain("team/qa/test-qa-skill");
      expect(formatted).toContain("project/test-project/project-skill");
    });

    it("groups skills by category", () => {
      const skills = store.listSkills();
      const formatted = store.formatSkillList(skills);
      expect(formatted).toContain("Coding Workflows");
      expect(formatted).toContain("Review & Audit");
      expect(formatted).toContain("Custom / Team-Specific");
    });

    it("shows scope badges for skills", () => {
      const skills = store.listSkills();
      const formatted = store.formatSkillList(skills);
      expect(formatted).toContain("[ORG]");
      expect(formatted).toContain("[TEAM:");
      expect(formatted).toContain("[PROJECT:");
    });

    it("returns message for empty skill list", () => {
      const formatted = store.formatSkillList([]);
      expect(formatted).toContain("No skills match");
    });

    it("includes skill descriptions in formatted output", () => {
      const skills = store.listSkills();
      const formatted = store.formatSkillList(skills);
      expect(formatted).toContain("org-level skill");
      expect(formatted).toContain("QA team skill");
    });
  });

  describe("combined filters", () => {
    it("category and scope filters work together", () => {
      const skills = store.listSkills({ category: "coding-workflow", scope: "org" });
      expect(skills.length).toBeGreaterThan(0);
      expect(skills.every((s) => s.category === "coding-workflow" && s.scope === "org")).toBe(true);
    });

    it("search and category filters work together", () => {
      const skills = store.listSkills({ category: "review-audit", search: "qa" });
      expect(skills.length).toBeGreaterThan(0);
      expect(skills.every((s) => s.category === "review-audit")).toBe(true);
    });

    it("project and category filters work together", () => {
      const skills = store.listSkills({ project: "test-project", category: "custom" });
      const projectSkill = skills.find((s) => s.id === "project/test-project/project-skill");
      expect(projectSkill).toBeDefined();
    });
  });
});
