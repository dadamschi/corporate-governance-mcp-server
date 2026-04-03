#!/usr/bin/env node
// ============================================================================
// Corporate Governance MCP Server
//
// Entry point. Wires together the policy store, project registry, audit
// logger, and MCP tool handlers. Supports both stdio (for Claude Code) and
// SSE (for network deployment) transports.
//
// Usage:
//   npx governance-mcp                     # stdio (default, for Claude Code)
//   npx governance-mcp --transport sse     # SSE on port 3100
//   npx governance-mcp --transport sse --port 8080
// ============================================================================

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { SSEServerTransport } from "@modelcontextprotocol/sdk/server/sse.js";
import express from "express";
import { resolve } from "node:path";
import { existsSync, mkdirSync } from "node:fs";
import { z } from "zod";

import { PolicyStore } from "./stores/policy-store.js";
import { ProjectRegistry } from "./stores/project-registry.js";
import { AuditLogger } from "./stores/audit-logger.js";
import { SkillStore } from "./stores/skill-store.js";
import { ComponentRegistry } from "./stores/component-registry.js";

import { GetGovernanceRulesSchema, handleGetGovernanceRules } from "./tools/get-governance-rules.js";
import { GetProjectContextSchema, handleGetProjectContext } from "./tools/get-project-context.js";
import { GetIntegrationContractSchema, handleGetIntegrationContract } from "./tools/get-integration-contract.js";
import { CheckDependencySchema, handleCheckDependency } from "./tools/check-dependency.js";
import { ReportGovernanceEventSchema, handleReportGovernanceEvent } from "./tools/report-governance-event.js";
import { GetSecurityPoliciesSchema, handleGetSecurityPolicies } from "./tools/get-security-policies.js";
import { ListSkillsSchema, handleListSkills } from "./tools/list-skills.js";
import { GetSkillSchema, handleGetSkill } from "./tools/get-skill.js";
import { ValidateExceptionSchema, handleValidateException } from "./tools/validate-exception.js";
import { CheckDesignSystemSchema, handleCheckDesignSystem } from "./tools/check-design-system.js";

import type { ServerConfig } from "./types/index.js";

// --- Configuration ----------------------------------------------------------

function loadConfig(): ServerConfig {
  const args = process.argv.slice(2);
  const getArg = (name: string, fallback: string): string => {
    const idx = args.indexOf(`--${name}`);
    return idx !== -1 && args[idx + 1] ? args[idx + 1] : fallback;
  };

  const baseDir = getArg("data-dir", resolve(process.cwd()));

  return {
    policiesDir: resolve(baseDir, getArg("policies-dir", "policies")),
    projectsDir: resolve(baseDir, getArg("projects-dir", "projects")),
    contractsDir: resolve(baseDir, getArg("contracts-dir", "contracts")),
    skillsDir: resolve(baseDir, getArg("skills-dir", "skills")),
    designSystemRegistryPath: resolve(baseDir, getArg("design-registry", "design-system/component-registry.json")),
    dependencyPolicyPath: resolve(baseDir, getArg("dep-policy", "policies/dependency-policy.json")),
    auditLogPath: resolve(baseDir, getArg("audit-log", "logs/audit.ndjson")),
    transport: getArg("transport", "stdio") as "stdio" | "sse",
    port: parseInt(getArg("port", "3100"), 10),
  };
}

// --- Server Setup -----------------------------------------------------------

function createServer(config: ServerConfig): McpServer {
  // Ensure required directories exist
  for (const dir of [config.policiesDir, config.projectsDir]) {
    if (!existsSync(dir)) {
      mkdirSync(dir, { recursive: true });
    }
  }

  // Initialize stores
  const policyStore = new PolicyStore(config.policiesDir);
  const projectRegistry = new ProjectRegistry(config.projectsDir, config.contractsDir);
  const auditLogger = new AuditLogger(config.auditLogPath);
  const skillStore = new SkillStore(config.skillsDir);
  const componentRegistry = new ComponentRegistry(config.designSystemRegistryPath);

  // Create MCP server
  const server = new McpServer({
    name: "corporate-governance",
    version: "1.0.0",
  });

  // --- Register Tools -------------------------------------------------------

  server.tool(
    "get_governance_rules",
    "Returns the active governance rules for a project, merged from organizational " +
      "defaults and project-level overrides. Call this at the start of a coding session " +
      "to understand what standards apply.",
    GetGovernanceRulesSchema,
    handleGetGovernanceRules(policyStore, projectRegistry, auditLogger)
  );

  server.tool(
    "get_project_context",
    "Returns the architectural context, patterns, canonical examples, and conventions " +
      "for a specific project. Use this to understand how a project is structured before " +
      "writing any code.",
    GetProjectContextSchema,
    handleGetProjectContext(projectRegistry, auditLogger)
  );

  server.tool(
    "get_integration_contract",
    "Returns the API contract (endpoints, models, auth, error codes) for an internal " +
      "service. Use this when building features that integrate with other services instead " +
      "of guessing at the API shape.",
    GetIntegrationContractSchema,
    handleGetIntegrationContract(projectRegistry, auditLogger)
  );

  server.tool(
    "check_dependency",
    "Checks a package against organizational policies before installing it. Validates " +
      "against approved/blocked lists, security advisories, license compatibility, and " +
      "maintenance status.",
    CheckDependencySchema,
    handleCheckDependency(config.dependencyPolicyPath, auditLogger)
  );

  server.tool(
    "report_governance_event",
    "Reports a governance-relevant event to the audit trail. Use this to flag security " +
      "concerns, note when a rule was overridden, or record validation results.",
    ReportGovernanceEventSchema,
    handleReportGovernanceEvent(auditLogger)
  );

  server.tool(
    "get_security_policies",
    "Returns the current security policies as a focused, security-only reference. These " +
      "rules are non-negotiable and cannot be overridden by project configuration.",
    GetSecurityPoliciesSchema,
    handleGetSecurityPolicies(policyStore, auditLogger)
  );

  // --- Skill Tools ------------------------------------------------------------

  server.tool(
    "list_skills",
    "Lists available enterprise skills filtered by team, project, and category. Skills are " +
      "reusable governed workflows (coding patterns, review checklists, onboarding guides) " +
      "that ensure consistency across the organization. Pass your team and project to see " +
      "all skills you have access to.",
    ListSkillsSchema,
    handleListSkills(skillStore, auditLogger)
  );

  server.tool(
    "get_skill",
    "Loads the full instruction set for an enterprise skill. Use this when a task matches " +
      "an available skill — the instructions become your workflow for the task, ensuring " +
      "governed, consistent output.",
    GetSkillSchema,
    handleGetSkill(skillStore, auditLogger)
  );

  // --- Exception Tools --------------------------------------------------------

  server.tool(
    "validate_exception",
    "Validates a governance exception request. When a developer needs to bypass a rule, " +
      "this tool scores their justification on four dimensions (reason, impact, mitigation, " +
      "completeness). Returns an approved formatted comment for code insertion, or specific " +
      "feedback on what needs to be strengthened. Non-overridable rules (security) are always denied.",
    ValidateExceptionSchema,
    handleValidateException(policyStore, auditLogger)
  );

  // --- Design System Tools ----------------------------------------------------

  server.tool(
    "check_design_system",
    "Validates UI components against the design system. Two modes: 'search' finds existing " +
      "components that match a description (use BEFORE creating new components to prevent " +
      "duplicates). 'validate' checks a proposed component against design standards — token " +
      "usage, prop naming, accessibility, and composition patterns.",
    CheckDesignSystemSchema,
    handleCheckDesignSystem(componentRegistry, auditLogger)
  );

  return server;
}

// --- Transport Layer --------------------------------------------------------

async function main(): Promise<void> {
  const config = loadConfig();
  const server = createServer(config);

  if (config.transport === "stdio") {
    // stdio transport — for Claude Code local usage
    const transport = new StdioServerTransport();
    await server.connect(transport);
    console.error(`Governance MCP server running (stdio transport)`);
  } else {
    // SSE transport — for network deployment
    const app = express();
    const transports = new Map<string, SSEServerTransport>();

    app.get("/sse", (req, res) => {
      const transport = new SSEServerTransport("/messages", res);
      const sessionId = transport.sessionId;
      transports.set(sessionId, transport);

      res.on("close", () => {
        transports.delete(sessionId);
      });

      server.connect(transport).catch(console.error);
    });

    app.post("/messages", (req, res) => {
      const sessionId = req.query.sessionId as string;
      const transport = transports.get(sessionId);
      if (transport) {
        transport.handlePostMessage(req, res);
      } else {
        res.status(404).json({ error: "Session not found" });
      }
    });

    // Health check endpoint
    app.get("/health", (_req, res) => {
      res.json({
        status: "ok",
        server: "corporate-governance",
        version: "1.0.0",
        activeSessions: transports.size,
      });
    });

    app.listen(config.port, () => {
      console.error(`Governance MCP server running on http://localhost:${config.port} (SSE transport)`);
      console.error(`  SSE endpoint: http://localhost:${config.port}/sse`);
      console.error(`  Health check: http://localhost:${config.port}/health`);
    });
  }
}

main().catch((err) => {
  console.error("Failed to start governance MCP server:", err);
  process.exit(1);
});
