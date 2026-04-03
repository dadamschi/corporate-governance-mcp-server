// ============================================================================
// get_integration_contract — returns the API contract, data models, and
// integration patterns for a service.
//
// When a developer asks Claude to build a feature that calls another internal
// service, Claude should use this tool instead of guessing at the API shape.
// This prevents integration bugs and ensures Claude uses the correct auth
// patterns, error codes, and data models.
// ============================================================================

import { z } from "zod";
import type { ProjectRegistry } from "../stores/project-registry.js";
import type { AuditLogger } from "../stores/audit-logger.js";

export const GetIntegrationContractSchema = {
  service_name: z.string().describe("The service to get the contract for, e.g. 'user-service'"),
  version: z.string().optional().describe("API version. Defaults to latest."),
  include: z
    .array(z.enum(["endpoints", "models", "auth", "error_codes"]))
    .optional()
    .default(["endpoints", "models", "auth", "error_codes"])
    .describe("Which sections of the contract to return"),
};

export function handleGetIntegrationContract(
  projectRegistry: ProjectRegistry,
  auditLogger: AuditLogger
) {
  return async (args: { service_name: string; version?: string; include?: string[] }) => {
    const include = args.include ?? ["endpoints", "models", "auth", "error_codes"];
    const contract = projectRegistry.getContract(args.service_name);

    if (!contract) {
      return {
        content: [
          {
            type: "text" as const,
            text:
              `No integration contract found for service "${args.service_name}".\n\n` +
              `This could mean:\n` +
              `- The service name is different from what you expect\n` +
              `- The contract hasn't been registered yet\n` +
              `- The service is external and not tracked in our registry\n\n` +
              `Ask the developer to check the service name or contact the platform team to register the contract.`,
          },
        ],
        isError: true,
      };
    }

    // If a specific version was requested and doesn't match, warn
    if (args.version && contract.version !== args.version) {
      const markdown = projectRegistry.formatContract(contract, include);
      auditLogger.logContractRequested(args.service_name);

      return {
        content: [
          {
            type: "text" as const,
            text:
              `**Warning:** You requested version ${args.version} but the latest registered contract is version ${contract.version}.\n\n` +
              markdown,
          },
        ],
      };
    }

    const markdown = projectRegistry.formatContract(contract, include);
    auditLogger.logContractRequested(args.service_name);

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
