// ============================================================================
// get_skill — loads the full instruction set for a specific enterprise skill.
//
// This is the delivery mechanism. When Claude identifies that a task matches
// an available skill, it calls this tool to get the complete instructions,
// examples, constraints, and suggested tool usage for that workflow.
//
// The skill's instructions become part of Claude's context for the current
// task, ensuring the developer gets a governed, consistent workflow.
// ============================================================================

import { z } from "zod";
import type { SkillStore } from "../stores/skill-store.js";
import type { AuditLogger } from "../stores/audit-logger.js";

export const GetSkillSchema = {
  skill_id: z.string().describe("The skill ID to load, e.g. 'org/create-api-endpoint'"),
  team: z
    .string()
    .optional()
    .describe("Developer's team — required for team-scoped skills"),
  project: z
    .string()
    .optional()
    .describe("Current project — required for project-scoped skills"),
};

export function handleGetSkill(
  skillStore: SkillStore,
  auditLogger: AuditLogger
) {
  return async (args: {
    skill_id: string;
    team?: string;
    project?: string;
  }) => {
    const skill = skillStore.getSkill(args.skill_id);

    if (!skill) {
      // Suggest listing available skills
      return {
        content: [
          {
            type: "text" as const,
            text:
              `Skill "${args.skill_id}" not found.\n\n` +
              `Use the \`list_skills\` tool to see available skills. ` +
              `Make sure you pass your team and project for the full catalog.`,
          },
        ],
        isError: true,
      };
    }

    // Informational scope notice — all skills are accessible, but Claude
    // should know when a skill was designed for a different team/project context.
    if (skill.scope === "team" && args.team && skill.teams?.length && !skill.teams.includes(args.team)) {
      // Skill is accessible, but note the intended audience in the output
      // (handled in formatSkillInstructions via the scope/teams metadata)
    }

    if (skill.scope === "project" && args.project && skill.projects?.length && !skill.projects.includes(args.project)) {
      // Same — accessible but may reference project-specific patterns
    }

    const markdown = skillStore.formatSkillInstructions(skill);

    auditLogger.log(
      "skill_requested",
      {
        skillId: skill.id,
        skillVersion: skill.version,
        category: skill.category,
        scope: skill.scope,
      },
      args.project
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
