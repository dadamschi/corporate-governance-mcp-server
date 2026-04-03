import { describe, it, expect, beforeEach } from "vitest";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { mkdirSync, rmSync } from "node:fs";
import { PolicyStore } from "../stores/policy-store.js";
import { ProjectRegistry } from "../stores/project-registry.js";
import { AuditLogger } from "../stores/audit-logger.js";
import { handleValidateException } from "../tools/validate-exception.js";
import { handleCheckDependency } from "../tools/check-dependency.js";
import { handleGetGovernanceRules } from "../tools/get-governance-rules.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const fixturesDir = join(__dirname, "fixtures");

describe("Tool Handlers", () => {
  let policyStore: PolicyStore;
  let projectRegistry: ProjectRegistry;
  let auditLogger: AuditLogger;
  let logDir: string;
  let logPath: string;

  beforeEach(() => {
    // Set up fixture paths
    const policiesDir = join(fixturesDir, "policies");
    const projectsDir = join(fixturesDir, "projects");
    const contractsDir = join(fixturesDir, "contracts");
    logDir = join(fixturesDir, "logs");
    logPath = join(logDir, "test-audit.ndjson");

    // Ensure log directory exists
    mkdirSync(logDir, { recursive: true });

    // Clean up old log file if it exists
    try {
      rmSync(logPath);
    } catch {
      // Ignore if file doesn't exist
    }

    // Initialize stores
    policyStore = new PolicyStore(policiesDir);
    projectRegistry = new ProjectRegistry(projectsDir, contractsDir);
    auditLogger = new AuditLogger(logPath);
  });

  describe("handleValidateException", () => {
    let handler: ReturnType<typeof handleValidateException>;

    beforeEach(() => {
      handler = handleValidateException(policyStore, auditLogger);
    });

    it("rejects non-overridable rules with DENIED response", async () => {
      const result = await handler({
        rule_id: "security/no-hardcoded-secrets",
        reason: "The Stripe SDK requires us to configure a callback that uses a hardcoded endpoint identifier",
        impact: "Risk of endpoint misconfiguration if the identifier changes",
        mitigation: "We validate the endpoint at startup and have runbooks for migration",
      });

      const text = result.content[0].text;
      expect(text).toContain("DENIED");
      expect(text).toContain("non-overridable");
    });

    it("rejects lazy reasons with NOT APPROVED", async () => {
      const result = await handler({
        rule_id: "quality/no-ai-slop",
        reason: "too hard",
        impact: "minor",
        mitigation: "none",
      });

      const text = result.content[0].text;
      expect(text).toContain("NOT APPROVED");
    });

    it("approves well-justified exceptions with detailed fields", async () => {
      const result = await handler({
        rule_id: "quality/no-ai-slop",
        reason: "The Stripe SDK returns a complex nested object structure that TypeScript cannot fully type, so we use `any` only for the webhook payload parsing because the SDK library itself exports `any` for this specific interface",
        impact: "Risk of silent runtime errors if Stripe changes their webhook payload schema without notice",
        mitigation: "We added comprehensive validation logic that parses the webhook payload at runtime and throws if required fields are missing, similar to a schema validator",
        expires: "2027-01-01",
      });

      const text = result.content[0].text;
      expect(text).toContain("APPROVED");
      expect(text).toMatch(/Score: \d+\/20/);
    });

    it("scores low for short/generic fields", async () => {
      const result = await handler({
        rule_id: "quality/no-ai-slop",
        reason: "needed",
        impact: "bad",
        mitigation: "we fixed it",
      });

      const text = result.content[0].text;
      expect(text).toContain("NOT APPROVED");
    });
  });

  describe("handleCheckDependency", () => {
    let handler: ReturnType<typeof handleCheckDependency>;

    beforeEach(() => {
      const dependencyPolicyPath = join(fixturesDir, "dependency-policy.json");
      handler = handleCheckDependency(dependencyPolicyPath, auditLogger);
    });

    it("denies blocked packages with FAIL status", async () => {
      const result = await handler({
        package_name: "moment",
      });

      const text = result.content[0].text;
      expect(text).toContain("FAIL");
      expect(text).toContain("block list");
      expect(text).toContain("not permitted");
    });

    it("passes approved packages with PASS status", async () => {
      const result = await handler({
        package_name: "lodash",
      });

      const text = result.content[0].text;
      expect(text).toContain("PASS");
      expect(text).toContain("approved list");
    });

    it("warns about unknown packages with WARN status", async () => {
      const result = await handler({
        package_name: "some-unknown-pkg",
      });

      const text = result.content[0].text;
      expect(text).toContain("WARN");
      expect(text).toContain("not on the approved list");
    });
  });

  describe("handleGetGovernanceRules", () => {
    let handler: ReturnType<typeof handleGetGovernanceRules>;

    beforeEach(() => {
      handler = handleGetGovernanceRules(policyStore, projectRegistry, auditLogger);
    });

    it("returns rules for a known project", async () => {
      const result = await handler({
        project: "test-frontend",
      });

      const text = result.content[0].text;
      expect(text).toContain("Governance Rules");
      expect(text).toContain("Security Rules");
    });

    it("applies project overrides to rules", async () => {
      const result = await handler({
        project: "test-frontend",
        scope: "quality",
      });

      const text = result.content[0].text;
      // test-frontend has ruleOverride for "quality/no-ai-slop": "warning"
      expect(text).toContain("Project overrides applied");
      expect(text).toContain("no-ai-slop");
      expect(text).toContain("[SHOULD]"); // warning badge
    });

    it("silently ignores non-overridable rule overrides", async () => {
      const result = await handler({
        project: "bad-overrides",
        scope: "security",
      });

      const text = result.content[0].text;
      // bad-overrides tries to disable security/no-hardcoded-secrets
      // but it should still appear with error severity
      expect(text).toContain("No Hardcoded Secrets");
      expect(text).toContain("[MUST]"); // error badge
      expect(text).not.toContain("disabled");
    });
  });
});
