// ============================================================================
// ProjectRegistry — knows about every governed project and its context.
//
// Projects are defined as JSON files in the projects/ directory. Each file
// describes a project's architecture, patterns, canonical examples, team,
// and integration points. The registry loads these at startup and refreshes
// periodically.
// ============================================================================

import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join, basename } from "node:path";
import type { ProjectConfig, IntegrationContract } from "../types/index.js";

export class ProjectRegistry {
  private projects: Map<string, ProjectConfig> = new Map();
  private contracts: Map<string, IntegrationContract> = new Map();
  private lastLoaded: number = 0;
  private readonly cacheTtlMs: number = 60_000; // 1 minute

  constructor(
    private readonly projectsDir: string,
    private readonly contractsDir: string
  ) {
    this.loadAll();
  }

  /**
   * Get a project's full configuration.
   */
  getProject(name: string): ProjectConfig | undefined {
    this.refreshIfStale();
    return this.projects.get(name);
  }

  /**
   * List all registered projects (name + description + team).
   */
  listProjects(): Array<{ name: string; description: string; team: string; type: string }> {
    this.refreshIfStale();
    return Array.from(this.projects.values()).map((p) => ({
      name: p.name,
      description: p.description,
      team: p.team,
      type: p.type,
    }));
  }

  /**
   * Get the integration contract for a service.
   */
  getContract(serviceName: string): IntegrationContract | undefined {
    this.refreshIfStale();
    return this.contracts.get(serviceName);
  }

  /**
   * Format project context as markdown for Claude.
   */
  formatProjectContext(
    project: ProjectConfig,
    include: string[] = ["architecture", "recent_decisions", "team_conventions", "dependencies"]
  ): string {
    const sections: string[] = [];

    sections.push(`# Project Context: ${project.name}\n`);
    sections.push(`**Type:** ${project.type} | **Team:** ${project.team}\n`);
    sections.push(project.description);
    sections.push("");

    if (include.includes("architecture")) {
      sections.push(`## Architecture\n`);
      sections.push(project.architecture.overview);
      sections.push("");

      if (project.architecture.directoryStructure) {
        sections.push("### Directory Structure\n");
        sections.push("```");
        sections.push(project.architecture.directoryStructure);
        sections.push("```\n");
      }

      if (project.architecture.layerHierarchy?.length) {
        sections.push("### Layer Hierarchy\n");
        sections.push("Requests must flow through these layers in order. Never skip a layer:\n");
        sections.push(project.architecture.layerHierarchy.join(" → "));
        sections.push("");
      }

      if (project.architecture.rules?.length) {
        sections.push("### Project Rules\n");
        sections.push("These are architectural and domain constraints for this project. Follow them when writing or modifying code:\n");
        for (const rule of project.architecture.rules) {
          sections.push(`- ${rule}`);
        }
        sections.push("");
      }
    }

    if (include.includes("team_conventions")) {
      if (project.canonicalExamples.length > 0) {
        sections.push("## Canonical Examples\n");
        sections.push("When building something new, model your code after these files:\n");
        for (const example of project.canonicalExamples) {
          sections.push(`- **${example.label}**: \`${example.path}\` — ${example.rationale}`);
        }
        sections.push("");
      }
    }

    if (include.includes("dependencies") && project.integrations?.length) {
      sections.push("## Service Integrations\n");
      for (const integration of project.integrations) {
        sections.push(
          `- **${integration.serviceName}** (${integration.protocol})` +
            (integration.contractPath ? ` — contract at \`${integration.contractPath}\`` : "")
        );
      }
      sections.push("");
      sections.push(
        "_Use the `get_integration_contract` tool if you need the full API contract for any of these services._"
      );
    }

    return sections.join("\n");
  }

  /**
   * Format an integration contract as markdown for Claude.
   */
  formatContract(contract: IntegrationContract, include: string[] = ["endpoints", "models", "auth", "error_codes"]): string {
    const sections: string[] = [];

    sections.push(`# Integration Contract: ${contract.service} (v${contract.version})\n`);
    sections.push(`**Base URL:** \`${contract.baseUrl}\``);
    sections.push("");

    if (include.includes("auth")) {
      sections.push("## Authentication\n");
      sections.push(`**Type:** ${contract.auth.type}`);
      sections.push(contract.auth.details);
      sections.push("");
    }

    if (include.includes("endpoints") && contract.endpoints.length > 0) {
      sections.push("## Endpoints\n");
      for (const ep of contract.endpoints) {
        sections.push(`### \`${ep.method} ${ep.path}\`\n`);
        sections.push(ep.description);
        if (ep.requestBody) {
          sections.push(`\n**Request:**\n\`\`\`typescript\n${ep.requestBody}\n\`\`\``);
        }
        if (ep.responseBody) {
          sections.push(`\n**Response:**\n\`\`\`typescript\n${ep.responseBody}\n\`\`\``);
        }
        sections.push("");
      }
    }

    if (include.includes("models") && contract.models.length > 0) {
      sections.push("## Data Models\n");
      for (const model of contract.models) {
        sections.push(`### ${model.name}\n`);
        sections.push(model.description);
        sections.push(`\n\`\`\`typescript\n${model.schema}\n\`\`\`\n`);
      }
    }

    if (include.includes("error_codes") && contract.errorCodes.length > 0) {
      sections.push("## Error Codes\n");
      for (const ec of contract.errorCodes) {
        sections.push(`- \`${ec.code}\` (HTTP ${ec.httpStatus}): ${ec.description}`);
      }
      sections.push("");
    }

    return sections.join("\n");
  }

  // --- Internal Methods -----------------------------------------------------

  private loadAll(): void {
    this.loadProjects();
    this.loadContracts();
    this.lastLoaded = Date.now();
  }

  private loadProjects(): void {
    this.projects.clear();
    if (!existsSync(this.projectsDir)) return;

    const files = readdirSync(this.projectsDir).filter((f) => f.endsWith(".json"));
    for (const file of files) {
      try {
        const raw = readFileSync(join(this.projectsDir, file), "utf-8");
        const config: ProjectConfig = JSON.parse(raw);
        this.projects.set(config.name, config);
      } catch (err) {
        console.error(`Failed to load project config ${file}:`, err);
      }
    }
  }

  private loadContracts(): void {
    this.contracts.clear();
    if (!existsSync(this.contractsDir)) return;

    const files = readdirSync(this.contractsDir).filter((f) => f.endsWith(".json"));
    for (const file of files) {
      try {
        const raw = readFileSync(join(this.contractsDir, file), "utf-8");
        const contract: IntegrationContract = JSON.parse(raw);
        this.contracts.set(contract.service, contract);
      } catch (err) {
        console.error(`Failed to load contract ${file}:`, err);
      }
    }
  }

  private refreshIfStale(): void {
    if (Date.now() - this.lastLoaded > this.cacheTtlMs) {
      this.loadAll();
    }
  }
}
