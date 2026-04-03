// ============================================================================
// AuditLogger — records every governance interaction for compliance and
// observability.
//
// Phase 1: writes NDJSON (newline-delimited JSON) to a local file.
// Phase 2+: swap the writer to ship events to your observability stack
// (Datadog, Splunk, CloudWatch, etc.) without changing the interface.
// ============================================================================

import { appendFileSync, existsSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { randomUUID } from "node:crypto";
import type { AuditEvent, AuditEventType } from "../types/index.js";

export class AuditLogger {
  constructor(private readonly logPath: string) {
    // Ensure the directory exists
    const dir = dirname(logPath);
    if (!existsSync(dir)) {
      mkdirSync(dir, { recursive: true });
    }
  }

  /**
   * Log a governance event. Returns the event ID for correlation.
   */
  log(
    eventType: AuditEventType,
    details: Record<string, unknown>,
    project?: string
  ): string {
    const event: AuditEvent = {
      id: randomUUID(),
      timestamp: new Date().toISOString(),
      eventType,
      project,
      details,
    };

    this.write(event);
    return event.id;
  }

  /**
   * Convenience method for logging rule requests.
   */
  logRulesRequested(project: string, scope: string, rulesCount: number, overrides: string[]): string {
    return this.log("rules_requested", { scope, rulesCount, overrides }, project);
  }

  /**
   * Convenience method for logging project context requests.
   */
  logContextRequested(project: string, include: string[]): string {
    return this.log("project_context_requested", { include }, project);
  }

  /**
   * Convenience method for logging integration contract requests.
   */
  logContractRequested(serviceName: string, requestingProject?: string): string {
    return this.log("integration_contract_requested", { serviceName }, requestingProject);
  }

  /**
   * Convenience method for logging dependency checks.
   */
  logDependencyChecked(packageName: string, version: string, allowed: boolean, project?: string): string {
    return this.log("dependency_checked", { packageName, version, allowed }, project);
  }

  /**
   * Convenience method for logging security flags.
   */
  logSecurityFlag(reason: string, details: Record<string, unknown>, project?: string): string {
    return this.log("security_flag", { reason, ...details }, project);
  }

  // --- Internal Methods -----------------------------------------------------

  private write(event: AuditEvent): void {
    try {
      const line = JSON.stringify(event) + "\n";
      appendFileSync(this.logPath, line, "utf-8");
    } catch (err) {
      // Audit logging should never crash the server.
      // In production, this would go to a fallback (stderr, metrics counter).
      console.error(`Audit write failed:`, err);
    }
  }
}
