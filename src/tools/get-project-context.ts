// ============================================================================
// get_project_context — returns architectural context, patterns, and
// conventions for a specific project.
//
// This supplements the static CLAUDE.md with dynamic information from the
// project registry. Claude calls this to understand how a project is
// structured before writing code.
// ============================================================================

import { z } from "zod";
import type { ProjectRegistry } from "../stores/project-registry.js";
import type { AuditLogger } from "../stores/audit-logger.js";

export const GetProjectContextSchema = {
  project: z.string().describe("Project identifier, e.g. 'billing-service'"),
  include: z
    .array(z.enum(["architecture", "recent_decisions", "team_conventions", "dependencies"]))
    .optional()
    .default(["architecture", "team_conventions", "dependencies"])
    .describe("Which sections to include in the response"),
};

export function handleGetProjectContext(
  projectRegistry: ProjectRegistry,
  auditLogger: AuditLogger
) {
  return async (args: { project: string; include?: string[] }) => {
    const include = args.include ?? ["architecture", "team_conventions", "dependencies"];
    const project = projectRegistry.getProject(args.project);

    if (!project) {
      // List available projects to help Claude correct the request
      const available = projectRegistry.listProjects();
      const projectList = available.map((p) => `- ${p.name} (${p.type}, team: ${p.team})`).join("\n");

      return {
        content: [
          {
            type: "text" as const,
            text:
              `Project "${args.project}" is not registered in the governance system.\n\n` +
              `Available projects:\n${projectList}\n\n` +
              `If this is a new project, it needs to be registered by the platform team.`,
          },
        ],
        isError: true,
      };
    }

    const markdown = projectRegistry.formatProjectContext(project, include);

    auditLogger.logContextRequested(args.project, include);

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
