// ============================================================================
// list_skills — returns a catalog of available enterprise skills filtered by
// the developer's team/project context and optional search criteria.
//
// Claude calls this when a developer asks "what skills are available?" or
// when Claude wants to check if there's an established workflow for a task
// before attempting it from scratch.
// ============================================================================

import { z } from "zod";
import type { SkillStore } from "../stores/skill-store.js";
import type { AuditLogger } from "../stores/audit-logger.js";

export const ListSkillsSchema = {
  team: z
    .string()
    .optional()
    .describe("Developer's team name — unlocks team-scoped skills"),
  project: z
    .string()
    .optional()
    .describe("Current project name — unlocks project-scoped skills"),
  category: z
    .enum(["coding-workflow", "review-audit", "onboarding", "custom"])
    .optional()
    .describe("Filter to a specific skill category"),
  scope: z
    .enum(["org", "team", "project"])
    .optional()
    .describe("Filter to a specific scope tier"),
  search: z
    .string()
    .optional()
    .describe("Free-text search across skill names, descriptions, and tags"),
};

export function handleListSkills(
  skillStore: SkillStore,
  auditLogger: AuditLogger
) {
  return async (args: {
    team?: string;
    project?: string;
    category?: string;
    scope?: string;
    search?: string;
  }) => {
    const skills = skillStore.listSkills({
      team: args.team,
      project: args.project,
      category: args.category as any,
      scope: args.scope as any,
      search: args.search,
    });

    const markdown = skillStore.formatSkillList(skills);

    auditLogger.log("skill_listed", {
      team: args.team,
      project: args.project,
      category: args.category,
      search: args.search,
      resultCount: skills.length,
    });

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
