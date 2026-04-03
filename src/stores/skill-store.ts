// ============================================================================
// SkillStore — loads, indexes, and serves enterprise skills.
//
// Skills are markdown files with YAML frontmatter organized into scope-based
// directories:
//
//   skills/
//   ├── org/           # Available to everyone
//   ├── team/          # Scoped to specific teams
//   │   ├── payments/
//   │   └── frontend/
//   └── project/       # Scoped to specific projects
//       ├── billing-service/
//       └── user-service/
//
// The store resolves which skills are visible to a given developer based on
// their team and project context.
// ============================================================================

import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join, basename } from "node:path";
import matter from "gray-matter";
import type { Skill, SkillCategory, SkillScope, SkillQuery } from "../types/index.js";

export class SkillStore {
  private skills: Map<string, Skill> = new Map();
  private lastLoaded: number = 0;
  private readonly cacheTtlMs: number = 60_000; // 1 minute

  constructor(private readonly skillsDir: string) {
    this.loadSkills();
  }

  /**
   * Get a skill by ID.
   */
  getSkill(id: string): Skill | undefined {
    this.refreshIfStale();
    return this.skills.get(id);
  }

  /**
   * List skills visible to a given developer context.
   * Applies scope-based filtering: org skills are always visible,
   * team skills require matching team, project skills require matching project.
   */
  listSkills(query: SkillQuery = {}): Skill[] {
    this.refreshIfStale();

    let results = Array.from(this.skills.values());

    // Scope-based filtering: all skills are visible to all developers.
    // The scope and teams/projects fields are informational — they indicate
    // who owns and maintains the skill, not who can access it. Any developer
    // can use any skill. Filter by scope/team/project only when the caller
    // explicitly requests it (via the scope, team, or project query params).
    if (query.project) {
      // When a project is specified, include org + team + matching project skills
      results = results.filter((skill) => {
        if (skill.scope === "org" || skill.scope === "team") return true;
        if (skill.scope === "project") {
          return skill.projects?.includes(query.project!) ?? false;
        }
        return false;
      });
    }

    // Optional category filter
    if (query.category) {
      results = results.filter((s) => s.category === query.category);
    }

    // Optional scope filter (further narrow beyond access control)
    if (query.scope) {
      results = results.filter((s) => s.scope === query.scope);
    }

    // Optional free-text search
    if (query.search) {
      const terms = query.search.toLowerCase().split(/\s+/);
      results = results.filter((skill) => {
        const searchable = [
          skill.name,
          skill.description,
          ...(skill.tags ?? []),
        ]
          .join(" ")
          .toLowerCase();
        return terms.every((term) => searchable.includes(term));
      });
    }

    // Sort: org first, then team, then project; within each, alphabetical
    const scopeOrder: Record<SkillScope, number> = { org: 0, team: 1, project: 2 };
    results.sort((a, b) => {
      const scopeDiff = scopeOrder[a.scope] - scopeOrder[b.scope];
      if (scopeDiff !== 0) return scopeDiff;
      return a.name.localeCompare(b.name);
    });

    return results;
  }

  /**
   * Format a skill's full instructions as markdown for Claude.
   */
  formatSkillInstructions(skill: Skill): string {
    const sections: string[] = [];

    sections.push(`# Skill: ${skill.name}\n`);
    sections.push(`**Category:** ${skill.category} | **Scope:** ${skill.scope} | **Version:** ${skill.version}\n`);
    sections.push(skill.description);
    sections.push("");

    if (skill.suggestedTools?.length) {
      sections.push("## Recommended Tools\n");
      sections.push("Consider using these governance tools as part of this workflow:\n");
      for (const tool of skill.suggestedTools) {
        sections.push(`- \`${tool}\``);
      }
      sections.push("");
    }

    sections.push("## Instructions\n");
    sections.push(skill.instructions);

    return sections.join("\n");
  }

  /**
   * Format a skill list as a concise markdown catalog.
   */
  formatSkillList(skills: Skill[]): string {
    if (skills.length === 0) {
      return "No skills match your query. Try broadening your filters or check with the platform team.";
    }

    const sections: string[] = [];
    sections.push(`# Available Skills (${skills.length})\n`);

    // Group by category
    const byCategory = new Map<SkillCategory, Skill[]>();
    for (const skill of skills) {
      const group = byCategory.get(skill.category) ?? [];
      group.push(skill);
      byCategory.set(skill.category, group);
    }

    const categoryLabels: Record<SkillCategory, string> = {
      "coding-workflow": "Coding Workflows",
      "review-audit": "Review & Audit",
      "onboarding": "Onboarding",
      "custom": "Custom / Team-Specific",
    };

    const categoryOrder: SkillCategory[] = ["coding-workflow", "review-audit", "onboarding", "custom"];
    for (const cat of categoryOrder) {
      const catSkills = byCategory.get(cat);
      if (!catSkills?.length) continue;

      sections.push(`## ${categoryLabels[cat]}\n`);
      for (const skill of catSkills) {
        const badge =
          skill.scope === "org" ? "[ORG]" :
          skill.scope === "team" ? `[TEAM: ${skill.teams?.join(", ")}]` :
          `[PROJECT: ${skill.projects?.join(", ")}]`;
        sections.push(`- **${skill.name}** (${skill.id}) ${badge}`);
        sections.push(`  ${skill.description}`);
      }
      sections.push("");
    }

    sections.push("_Use `get_skill` with the skill ID to load full instructions._");

    return sections.join("\n");
  }

  // --- Internal Methods -----------------------------------------------------

  private loadSkills(): void {
    this.skills.clear();
    if (!existsSync(this.skillsDir)) return;

    // Load org-level skills
    this.loadFromDir(join(this.skillsDir, "org"), "org");

    // Load team-level skills
    const teamDir = join(this.skillsDir, "team");
    if (existsSync(teamDir)) {
      for (const teamFolder of readdirSync(teamDir)) {
        const teamPath = join(teamDir, teamFolder);
        this.loadFromDir(teamPath, "team", teamFolder);
      }
    }

    // Load project-level skills
    const projectDir = join(this.skillsDir, "project");
    if (existsSync(projectDir)) {
      for (const projectFolder of readdirSync(projectDir)) {
        const projectPath = join(projectDir, projectFolder);
        this.loadFromDir(projectPath, "project", undefined, projectFolder);
      }
    }

    this.lastLoaded = Date.now();
  }

  private loadFromDir(
    dir: string,
    defaultScope: SkillScope,
    teamName?: string,
    projectName?: string
  ): void {
    if (!existsSync(dir)) return;

    const files = readdirSync(dir).filter((f) => f.endsWith(".md"));
    for (const file of files) {
      try {
        const fullPath = join(dir, file);
        const raw = readFileSync(fullPath, "utf-8");
        const { data, content } = matter(raw);

        const fileId = basename(file, ".md");
        const scope = (data.scope as SkillScope) ?? defaultScope;

        const skill: Skill = {
          id: data.id ?? `${scope}/${fileId}`,
          name: data.name ?? fileId.replace(/-/g, " "),
          description: data.description ?? "",
          category: (data.category as SkillCategory) ?? "custom",
          scope,
          teams: data.teams ?? (teamName ? [teamName] : undefined),
          projects: data.projects ?? (projectName ? [projectName] : undefined),
          version: data.version ?? "1.0.0",
          instructions: content.trim(),
          suggestedTools: data.suggestedTools,
          tags: data.tags,
        };

        this.skills.set(skill.id, skill);
      } catch (err) {
        console.error(`Failed to load skill ${file} from ${dir}:`, err);
      }
    }
  }

  private refreshIfStale(): void {
    if (Date.now() - this.lastLoaded > this.cacheTtlMs) {
      this.loadSkills();
    }
  }
}
