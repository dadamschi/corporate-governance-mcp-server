// ============================================================================
// report_governance_event — allows Claude to report governance-relevant
// events back to the audit trail.
//
// This is used when Claude detects something noteworthy during a coding
// session: a security concern, a pattern violation it chose to flag, or a
// situation where it overrode a governance rule at the developer's request.
// ============================================================================

import { z } from "zod";
import type { AuditLogger } from "../stores/audit-logger.js";
import type { AuditEventType } from "../types/index.js";

export const ReportGovernanceEventSchema = {
  event_type: z
    .enum([
      "security_flag",
      "rule_overridden",
      "code_validated",
    ])
    .describe("The type of event being reported"),
  project: z.string().describe("Which project this event relates to"),
  description: z.string().describe("Human-readable description of what happened"),
  details: z
    .record(z.unknown())
    .optional()
    .default({})
    .describe("Additional structured data about the event"),
};

export function handleReportGovernanceEvent(auditLogger: AuditLogger) {
  return async (args: {
    event_type: string;
    project: string;
    description: string;
    details?: Record<string, unknown>;
  }) => {
    const eventId = auditLogger.log(
      args.event_type as AuditEventType,
      {
        description: args.description,
        ...args.details,
      },
      args.project
    );

    // Respond with confirmation
    let response = `Governance event recorded (ID: ${eventId}).`;

    // If it's a security flag, add urgency
    if (args.event_type === "security_flag") {
      response +=
        "\n\n**Security events are reviewed by the platform team.** " +
        "If this is urgent, the developer should also notify the security team directly.";

      auditLogger.logSecurityFlag(args.description, args.details ?? {}, args.project);
    }

    return {
      content: [
        {
          type: "text" as const,
          text: response,
        },
      ],
    };
  };
}
