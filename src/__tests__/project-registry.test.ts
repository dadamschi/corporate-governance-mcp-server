import { describe, it, expect, beforeEach } from "vitest";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { ProjectRegistry } from "../stores/project-registry.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const projectsDir = join(__dirname, "fixtures", "projects");
const contractsDir = join(__dirname, "fixtures", "contracts");

describe("ProjectRegistry", () => {
  let registry: ProjectRegistry;

  beforeEach(() => {
    registry = new ProjectRegistry(projectsDir, contractsDir);
  });

  describe("Loading", () => {
    it("loads all 3 projects from fixture dir", () => {
      const projects = registry.listProjects();
      expect(projects).toHaveLength(3);
      expect(projects.map((p) => p.name)).toContain("test-frontend");
      expect(projects.map((p) => p.name)).toContain("test-api");
      expect(projects.map((p) => p.name)).toContain("bad-overrides");
    });
  });

  describe("getProject", () => {
    it("returns correct config for test-frontend", () => {
      const project = registry.getProject("test-frontend");
      expect(project).toBeDefined();
      expect(project?.name).toBe("test-frontend");
      expect(project?.type).toBe("frontend-app");
      expect(project?.team).toBe("frontend");
      expect(project?.description).toBe("A test frontend application.");
    });

    it("returns correct config for test-api", () => {
      const project = registry.getProject("test-api");
      expect(project).toBeDefined();
      expect(project?.name).toBe("test-api");
      expect(project?.type).toBe("api-service");
      expect(project?.team).toBe("payments");
      expect(project?.description).toBe("A test API service.");
    });

    it("returns undefined for nonexistent project", () => {
      const project = registry.getProject("nonexistent");
      expect(project).toBeUndefined();
    });
  });

  describe("listProjects", () => {
    it("returns array with name, description, team, and type for each project", () => {
      const projects = registry.listProjects();
      expect(projects[0]).toHaveProperty("name");
      expect(projects[0]).toHaveProperty("description");
      expect(projects[0]).toHaveProperty("team");
      expect(projects[0]).toHaveProperty("type");
    });

    it("includes all 3 projects", () => {
      const projects = registry.listProjects();
      const names = projects.map((p) => p.name);
      expect(names).toContain("test-frontend");
      expect(names).toContain("test-api");
      expect(names).toContain("bad-overrides");
    });
  });

  describe("Architecture rules", () => {
    it("test-api.architecture.rules has 2 rules", () => {
      const project = registry.getProject("test-api");
      expect(project?.architecture.rules).toHaveLength(2);
      expect(project?.architecture.rules).toContain("Route handlers must not contain business logic.");
      expect(project?.architecture.rules).toContain("All monetary values stored as integer cents.");
    });

    it("test-frontend.architecture.rules has 2 rules", () => {
      const project = registry.getProject("test-frontend");
      expect(project?.architecture.rules).toHaveLength(2);
    });
  });

  describe("Layer hierarchy", () => {
    it("test-api has layerHierarchy defined", () => {
      const project = registry.getProject("test-api");
      expect(project?.architecture.layerHierarchy).toBeDefined();
      expect(project?.architecture.layerHierarchy).toEqual(["api", "services", "repositories", "database"]);
    });

    it("test-frontend has no layerHierarchy", () => {
      const project = registry.getProject("test-frontend");
      expect(project?.architecture.layerHierarchy).toBeUndefined();
    });
  });

  describe("formatProjectContext", () => {
    it("includes project name and basic info", () => {
      const project = registry.getProject("test-frontend");
      const context = registry.formatProjectContext(project!);
      expect(context).toContain("test-frontend");
      expect(context).toContain("frontend-app");
      expect(context).toContain("frontend");
    });

    it("includes architecture section", () => {
      const project = registry.getProject("test-api");
      const context = registry.formatProjectContext(project!);
      expect(context).toContain("## Architecture");
      expect(context).toContain("A Fastify API service.");
    });

    it("includes project rules", () => {
      const project = registry.getProject("test-api");
      const context = registry.formatProjectContext(project!);
      expect(context).toContain("### Project Rules");
      expect(context).toContain("Route handlers must not contain business logic.");
      expect(context).toContain("All monetary values stored as integer cents.");
    });

    it("includes layer hierarchy for test-api", () => {
      const project = registry.getProject("test-api");
      const context = registry.formatProjectContext(project!);
      expect(context).toContain("### Layer Hierarchy");
      expect(context).toContain("api → services → repositories → database");
    });

    it("includes canonical examples", () => {
      const project = registry.getProject("test-frontend");
      const context = registry.formatProjectContext(project!);
      expect(context).toContain("## Canonical Examples");
      expect(context).toContain("UserCard.tsx");
      expect(context).toContain("Component");
    });

    it("includes service integrations", () => {
      const project = registry.getProject("test-frontend");
      const context = registry.formatProjectContext(project!);
      expect(context).toContain("## Service Integrations");
      expect(context).toContain("user-service");
      expect(context).toContain("rest");
    });

    it("respects include parameter to exclude sections", () => {
      const project = registry.getProject("test-api");
      const context = registry.formatProjectContext(project!, ["architecture"]);
      expect(context).toContain("## Architecture");
      expect(context).not.toContain("## Canonical Examples");
    });

    it("includes get_integration_contract tool mention when dependencies present", () => {
      const project = registry.getProject("test-frontend");
      const context = registry.formatProjectContext(project!);
      expect(context).toContain("get_integration_contract");
    });

    it("works with empty include array", () => {
      const project = registry.getProject("test-frontend");
      const context = registry.formatProjectContext(project!, []);
      expect(context).toContain("test-frontend");
      expect(context).not.toContain("## Architecture");
    });
  });

  describe("Integration contracts", () => {
    it("getContract returns contract for user-service", () => {
      const contract = registry.getContract("user-service");
      expect(contract).toBeDefined();
      expect(contract?.service).toBe("user-service");
      expect(contract?.version).toBe("2.0.0");
    });

    it("getContract returns undefined for nonexistent service", () => {
      const contract = registry.getContract("nonexistent-service");
      expect(contract).toBeUndefined();
    });

    it("contract has correct base URL", () => {
      const contract = registry.getContract("user-service");
      expect(contract?.baseUrl).toBe("https://api.internal.test.com/users");
    });

    it("contract has correct auth type", () => {
      const contract = registry.getContract("user-service");
      expect(contract?.auth.type).toBe("internal-mtls");
      expect(contract?.auth.details).toContain("mTLS");
    });

    it("contract has endpoints", () => {
      const contract = registry.getContract("user-service");
      expect(contract?.endpoints).toHaveLength(1);
      const endpoint = contract?.endpoints[0];
      expect(endpoint?.method).toBe("GET");
      expect(endpoint?.path).toBe("/v2/users/:id");
    });

    it("contract has data models", () => {
      const contract = registry.getContract("user-service");
      expect(contract?.models).toHaveLength(1);
      const model = contract?.models[0];
      expect(model?.name).toBe("User");
      expect(model?.description).toContain("user");
    });

    it("contract has error codes", () => {
      const contract = registry.getContract("user-service");
      expect(contract?.errorCodes).toHaveLength(1);
      const error = contract?.errorCodes[0];
      expect(error?.code).toBe("USER_NOT_FOUND");
      expect(error?.httpStatus).toBe(404);
    });
  });

  describe("formatContract", () => {
    it("includes service name and version", () => {
      const contract = registry.getContract("user-service")!;
      const markdown = registry.formatContract(contract);
      expect(markdown).toContain("user-service");
      expect(markdown).toContain("2.0.0");
    });

    it("includes base URL", () => {
      const contract = registry.getContract("user-service")!;
      const markdown = registry.formatContract(contract);
      expect(markdown).toContain("https://api.internal.test.com/users");
    });

    it("includes endpoints section", () => {
      const contract = registry.getContract("user-service")!;
      const markdown = registry.formatContract(contract);
      expect(markdown).toContain("## Endpoints");
      expect(markdown).toContain("GET /v2/users/:id");
      expect(markdown).toContain("Get a user by ID.");
    });

    it("includes data models section", () => {
      const contract = registry.getContract("user-service")!;
      const markdown = registry.formatContract(contract);
      expect(markdown).toContain("## Data Models");
      expect(markdown).toContain("User");
      expect(markdown).toContain("interface User");
    });

    it("includes error codes section", () => {
      const contract = registry.getContract("user-service")!;
      const markdown = registry.formatContract(contract);
      expect(markdown).toContain("## Error Codes");
      expect(markdown).toContain("USER_NOT_FOUND");
      expect(markdown).toContain("404");
    });

    it("includes auth section", () => {
      const contract = registry.getContract("user-service")!;
      const markdown = registry.formatContract(contract);
      expect(markdown).toContain("## Authentication");
      expect(markdown).toContain("internal-mtls");
    });

    it("respects include parameter to exclude sections", () => {
      const contract = registry.getContract("user-service")!;
      const markdown = registry.formatContract(contract, ["endpoints"]);
      expect(markdown).toContain("## Endpoints");
      expect(markdown).not.toContain("## Data Models");
    });

    it("works with empty include array", () => {
      const contract = registry.getContract("user-service")!;
      const markdown = registry.formatContract(contract, []);
      expect(markdown).toContain("user-service");
      expect(markdown).not.toContain("## Endpoints");
    });
  });

  describe("Integrations in projects", () => {
    it("test-frontend has integrations", () => {
      const project = registry.getProject("test-frontend");
      expect(project?.integrations).toBeDefined();
      expect(project?.integrations).toHaveLength(1);
      expect(project?.integrations?.[0].serviceName).toBe("user-service");
      expect(project?.integrations?.[0].protocol).toBe("rest");
    });

    it("test-api has no integrations", () => {
      const project = registry.getProject("test-api");
      expect(project?.integrations).toBeUndefined();
    });
  });

  describe("Rule overrides", () => {
    it("test-frontend has ruleOverrides", () => {
      const project = registry.getProject("test-frontend");
      expect(project?.ruleOverrides).toBeDefined();
      expect(project?.ruleOverrides?.["quality/no-ai-slop"]).toBe("warning");
    });

    it("test-api has empty ruleOverrides", () => {
      const project = registry.getProject("test-api");
      expect(project?.ruleOverrides).toBeDefined();
      expect(project?.ruleOverrides).toEqual({});
    });

    it("bad-overrides project has attempted security rule disable", () => {
      const project = registry.getProject("bad-overrides");
      expect(project?.ruleOverrides).toBeDefined();
      expect(project?.ruleOverrides?.["security/no-hardcoded-secrets"]).toBe("off");
    });
  });

  describe("Edge cases", () => {
    it("handles missing contracts dir gracefully", () => {
      const emptyRegistry = new ProjectRegistry(projectsDir, join(__dirname, "fixtures", "nonexistent"));
      const contract = emptyRegistry.getContract("user-service");
      expect(contract).toBeUndefined();
    });

    it("handles missing projects dir gracefully", () => {
      const emptyRegistry = new ProjectRegistry(join(__dirname, "fixtures", "nonexistent"), contractsDir);
      const projects = emptyRegistry.listProjects();
      expect(projects).toHaveLength(0);
    });

    it("returns empty list from listProjects when both dirs missing", () => {
      const emptyRegistry = new ProjectRegistry(
        join(__dirname, "fixtures", "nonexistent"),
        join(__dirname, "fixtures", "nonexistent")
      );
      const projects = emptyRegistry.listProjects();
      expect(projects).toHaveLength(0);
    });

    it("test-api has directory structure", () => {
      const project = registry.getProject("test-api");
      expect(project?.architecture.directoryStructure).toBeDefined();
      expect(project?.architecture.directoryStructure).toContain("src/");
    });
  });

  describe("Project stack information", () => {
    it("test-frontend has correct stack info", () => {
      const project = registry.getProject("test-frontend");
      expect(project?.stack.runtime).toBe("Node.js 20");
      expect(project?.stack.framework).toBe("Next.js");
      expect(project?.stack.testFramework).toBe("Vitest");
    });

    it("test-api has database in stack", () => {
      const project = registry.getProject("test-api");
      expect(project?.stack.database).toBe("PostgreSQL");
    });
  });
});
