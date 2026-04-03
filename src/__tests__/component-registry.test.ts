import { describe, it, expect, beforeEach } from "vitest";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { ComponentRegistry } from "../stores/component-registry.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const registryPath = join(__dirname, "fixtures", "design-system", "component-registry.json");
const nonexistentPath = join(__dirname, "fixtures", "nonexistent", "registry.json");

describe("ComponentRegistry", () => {
  let registry: ComponentRegistry;
  let emptyRegistry: ComponentRegistry;

  beforeEach(() => {
    registry = new ComponentRegistry(registryPath);
    emptyRegistry = new ComponentRegistry(nonexistentPath);
  });

  describe("isAvailable", () => {
    it("returns true when registry is loaded", () => {
      expect(registry.isAvailable()).toBe(true);
    });

    it("returns false for nonexistent registry file", () => {
      expect(emptyRegistry.isAvailable()).toBe(false);
    });
  });

  describe("getMetadata", () => {
    it("returns correct package metadata", () => {
      const metadata = registry.getMetadata();
      expect(metadata).toBeDefined();
      expect(metadata?.packageName).toBe("@test/design-system");
      expect(metadata?.version).toBe("1.0.0");
    });

    it("returns correct component count", () => {
      const metadata = registry.getMetadata();
      expect(metadata?.componentCount).toBe(3);
    });

    it("returns correct token count", () => {
      const metadata = registry.getMetadata();
      expect(metadata?.tokenCount).toBe(4);
    });

    it("returns generatedAt timestamp", () => {
      const metadata = registry.getMetadata();
      expect(metadata?.generatedAt).toBe("2026-04-01T00:00:00Z");
    });

    it("returns null for missing registry", () => {
      const metadata = emptyRegistry.getMetadata();
      expect(metadata).toBeNull();
    });
  });

  describe("searchComponents", () => {
    it("exact name match scores highest", () => {
      const results = registry.searchComponents("button");
      expect(results.length).toBeGreaterThan(0);
      expect(results[0]?.component.name).toBe("Button");
      expect(results[0]?.relevance).toBeGreaterThan(40);
    });

    it("keyword match works", () => {
      const results = registry.searchComponents("submit");
      expect(results.length).toBeGreaterThan(0);
      const button = results.find((r) => r.component.name === "Button");
      expect(button).toBeDefined();
      expect(button?.matchReason).toContain("keyword");
    });

    it("semantic search across description", () => {
      const results = registry.searchComponents("user profile");
      expect(results.length).toBeGreaterThan(0);
      const profileCard = results.find((r) => r.component.name === "ProfileCard");
      expect(profileCard).toBeDefined();
    });

    it("deprecated components get penalty", () => {
      const results = registry.searchComponents("dialog");
      expect(results.length).toBeGreaterThan(0);
      const oldModal = results.find((r) => r.component.name === "OldModal");
      expect(oldModal).toBeDefined();
      expect(oldModal?.matchReason).toContain("deprecated");
      expect(oldModal?.relevance).toBeLessThan(30);
    });

    it("category filter works", () => {
      const results = registry.searchComponents("action", "data-display");
      const button = results.find((r) => r.component.name === "Button");
      expect(button).toBeUndefined();
    });

    it("category filter includes correct components", () => {
      const results = registry.searchComponents("profile", "data-display");
      const profileCard = results.find((r) => r.component.name === "ProfileCard");
      expect(profileCard).toBeDefined();
    });

    it("empty query returns no results", () => {
      const results = registry.searchComponents("");
      expect(results).toHaveLength(0);
    });

    it("search is case-insensitive", () => {
      const resultsLower = registry.searchComponents("button");
      const resultsUpper = registry.searchComponents("BUTTON");
      expect(resultsLower.length).toBe(resultsUpper.length);
      expect(resultsLower[0]?.component.name).toBe(resultsUpper[0]?.component.name);
    });

    it("results are sorted by relevance descending", () => {
      const results = registry.searchComponents("button action click");
      for (let i = 0; i < results.length - 1; i++) {
        expect(results[i]!.relevance).toBeGreaterThanOrEqual(results[i + 1]!.relevance);
      }
    });
  });

  describe("getComponent", () => {
    it("returns component by exact name match", () => {
      const component = registry.getComponent("Button");
      expect(component).toBeDefined();
      expect(component?.name).toBe("Button");
    });

    it("case insensitive lookup", () => {
      const componentLower = registry.getComponent("button");
      const componentUpper = registry.getComponent("BUTTON");
      const componentMixed = registry.getComponent("Button");
      expect(componentLower?.name).toBe(componentUpper?.name);
      expect(componentUpper?.name).toBe(componentMixed?.name);
    });

    it("returns undefined for nonexistent component", () => {
      const component = registry.getComponent("NonexistentComponent");
      expect(component).toBeUndefined();
    });

    it("returns component with all fields populated", () => {
      const component = registry.getComponent("Button");
      expect(component?.name).toBe("Button");
      expect(component?.package).toBe("@test/design-system");
      expect(component?.description).toBeDefined();
      expect(component?.props).toBeDefined();
      expect(component?.variants).toBeDefined();
      expect(component?.keywords).toBeDefined();
    });
  });

  describe("getTokens", () => {
    it("returns all tokens without filter", () => {
      const tokens = registry.getTokens();
      expect(tokens).toHaveLength(4);
    });

    it("filters tokens by color category", () => {
      const colorTokens = registry.getTokens("color");
      expect(colorTokens).toHaveLength(2);
      expect(colorTokens.every((t) => t.category === "color")).toBe(true);
    });

    it("filters tokens by spacing category", () => {
      const spacingTokens = registry.getTokens("spacing");
      expect(spacingTokens).toHaveLength(2);
      expect(spacingTokens.every((t) => t.category === "spacing")).toBe(true);
    });

    it("returns empty array for nonexistent category", () => {
      const tokens = registry.getTokens("typography");
      expect(tokens).toHaveLength(0);
    });

    it("tokens include name, value, and category", () => {
      const tokens = registry.getTokens("color");
      expect(tokens[0]?.name).toBeDefined();
      expect(tokens[0]?.value).toBeDefined();
      expect(tokens[0]?.category).toBe("color");
    });
  });

  describe("validateDesignCompliance", () => {
    it("registry unavailable returns warning", () => {
      const result = emptyRegistry.validateDesignCompliance({
        componentName: "Test",
        description: "A test component",
      });
      expect(result.compliant).toBe(true);
      expect(result.checks.some((c) => c.status === "warn" && c.rule === "registry-available")).toBe(true);
    });

    it("hardcoded colors fail validation", () => {
      const result = registry.validateDesignCompliance({
        componentName: "BadButton",
        description: "A button with hardcoded colors",
        colorValues: ["#FF0000"],
      });
      const colorCheck = result.checks.find((c) => c.rule === "use-design-tokens-color");
      expect(colorCheck?.status).toBe("fail");
      expect(colorCheck?.message).toContain("#FF0000");
    });

    it("design token colors pass validation", () => {
      const result = registry.validateDesignCompliance({
        componentName: "GoodButton",
        description: "A button with design tokens",
        colorValues: ["#3B82F6"],
      });
      const colorCheck = result.checks.find((c) => c.rule === "use-design-tokens-color");
      expect(colorCheck?.status).toBe("pass");
    });

    it("var() and token() references pass validation", () => {
      const result = registry.validateDesignCompliance({
        componentName: "CSSButton",
        description: "A button using CSS variables",
        colorValues: ["var(--primary-color)", "token(colors.primary)"],
      });
      const colorCheck = result.checks.find((c) => c.rule === "use-design-tokens-color");
      expect(colorCheck?.status).toBe("pass");
    });

    it("hardcoded spacing fails validation", () => {
      const result = registry.validateDesignCompliance({
        componentName: "BadSpacing",
        description: "Component with invalid spacing",
        spacingValues: ["13px"],
      });
      const spacingCheck = result.checks.find((c) => c.rule === "use-design-tokens-spacing");
      expect(spacingCheck?.status).toBe("fail");
      expect(spacingCheck?.message).toContain("13px");
    });

    it("valid spacing values pass validation", () => {
      const result = registry.validateDesignCompliance({
        componentName: "GoodSpacing",
        description: "Component with valid spacing",
        spacingValues: ["16px"],
      });
      const spacingCheck = result.checks.find((c) => c.rule === "use-design-tokens-spacing");
      expect(spacingCheck?.status).toBe("pass");
    });

    it("missing accessibility fails validation", () => {
      const result = registry.validateDesignCompliance({
        componentName: "BadA11y",
        description: "Component without accessibility",
        hasA11y: false,
      });
      const a11yCheck = result.checks.find((c) => c.rule === "accessibility-required");
      expect(a11yCheck?.status).toBe("fail");
      expect(a11yCheck?.suggestion).toContain("Required:");
    });

    it("accessibility included passes validation", () => {
      const result = registry.validateDesignCompliance({
        componentName: "GoodA11y",
        description: "Component with accessibility",
        hasA11y: true,
      });
      const a11yCheck = result.checks.find((c) => c.rule === "accessibility-required");
      expect(a11yCheck?.status).toBe("pass");
    });

    it("anti-pattern detection fails validation", () => {
      const result = registry.validateDesignCompliance({
        componentName: "BadPattern",
        description: "component with inline styles and custom modal",
      });
      const patternCheck = result.checks.find((c) => c.rule === "no-anti-patterns");
      expect(patternCheck?.status).toBe("fail");
      expect(patternCheck?.message).toContain("anti-pattern");
    });

    it("duplicate detection triggers warning for high-relevance matches", () => {
      const result = registry.validateDesignCompliance({
        componentName: "DuplicateButton",
        description: "A clickable button for user actions and form submissions",
      });
      const duplicateCheck = result.checks.find((c) => c.rule === "no-duplicate-components");
      expect(duplicateCheck?.status).toBe("fail");
      expect(duplicateCheck?.message).toContain("Existing component");
    });

    it("duplicate detection partial matches warn", () => {
      const result = registry.validateDesignCompliance({
        componentName: "SimilarButton",
        description: "something that clicks and performs an action",
      });
      const duplicateCheck = result.checks.find((c) => c.rule === "no-duplicate-components");
      expect(duplicateCheck?.status).toMatch(/fail|warn/);
    });

    it("unique component passes duplicate detection", () => {
      const result = registry.validateDesignCompliance({
        componentName: "HexagonalMeshRenderer",
        description: "renders three-dimensional hexagonal crystallography lattice grids",
      });
      const duplicateCheck = result.checks.find((c) => c.rule === "no-duplicate-components");
      expect(duplicateCheck?.status).toBe("pass");
    });

    it("clean proposal returns compliant", () => {
      const result = registry.validateDesignCompliance({
        componentName: "HexagonalMeshRenderer",
        description: "renders three-dimensional hexagonal crystallography lattice grids",
        colorValues: ["#3B82F6"],
        spacingValues: ["16px"],
        hasA11y: true,
      });
      expect(result.compliant).toBe(true);
      expect(result.checks.every((c) => c.status !== "fail")).toBe(true);
    });

    it("non-compliant proposal returns false when failures present", () => {
      const result = registry.validateDesignCompliance({
        componentName: "BadComponent",
        description: "A button with hardcoded colors and no accessibility",
        colorValues: ["#FF0000"],
        hasA11y: false,
      });
      expect(result.compliant).toBe(false);
      expect(result.checks.some((c) => c.status === "fail")).toBe(true);
    });

    it("includes all standard checks in result", () => {
      const result = registry.validateDesignCompliance({
        componentName: "FullCheck",
        description: "Test component",
      });
      const rules = result.checks.map((c) => c.rule);
      expect(rules).toContain("no-duplicate-components");
      expect(rules).toContain("accessibility-required");
      expect(rules).toContain("no-anti-patterns");
    });

    it("includes suggestion field for failed checks", () => {
      const result = registry.validateDesignCompliance({
        componentName: "BadButton",
        description: "A button with hardcoded colors",
        colorValues: ["#FF0000"],
      });
      const colorCheck = result.checks.find((c) => c.rule === "use-design-tokens-color");
      expect(colorCheck?.suggestion).toBeDefined();
      expect(colorCheck?.suggestion?.length).toBeGreaterThan(0);
    });
  });

  describe("getComponentsByCategory", () => {
    it("filters components by category", () => {
      const components = registry.getComponentsByCategory("data-input");
      expect(components.length).toBeGreaterThan(0);
      expect(components.every((c) => c.category === "data-input")).toBe(true);
    });

    it("returns correct components for data-display category", () => {
      const components = registry.getComponentsByCategory("data-display");
      const profileCard = components.find((c) => c.name === "ProfileCard");
      expect(profileCard).toBeDefined();
    });

    it("returns empty array for nonexistent category", () => {
      const components = registry.getComponentsByCategory("nonexistent");
      expect(components).toHaveLength(0);
    });
  });

  describe("getStandards", () => {
    it("returns design standards", () => {
      const standards = registry.getStandards();
      expect(standards).toBeDefined();
      expect(standards?.propNamingConventions).toBeDefined();
      expect(standards?.a11yRequirements).toBeDefined();
      expect(standards?.spacingScale).toBeDefined();
    });

    it("standards include anti-patterns", () => {
      const standards = registry.getStandards();
      expect(standards?.antiPatterns).toBeDefined();
      expect(standards?.antiPatterns.length).toBeGreaterThan(0);
    });

    it("standards include accessibility requirements", () => {
      const standards = registry.getStandards();
      expect(standards?.a11yRequirements).toContain("ARIA labels");
    });

    it("returns null when registry is unavailable", () => {
      const standards = emptyRegistry.getStandards();
      expect(standards).toBeNull();
    });
  });

  describe("integration scenarios", () => {
    it("search and compliance work together", () => {
      const searchResults = registry.searchComponents("button");
      expect(searchResults.length).toBeGreaterThan(0);

      const proposal = {
        componentName: "ButtonVariant",
        description: searchResults[0]!.component.description,
        colorValues: ["#3B82F6"],
        hasA11y: true,
      };
      const compliance = registry.validateDesignCompliance(proposal);
      expect(compliance.checks.some((c) => c.status === "fail")).toBe(true);
    });

    it("metadata and component retrieval work together", () => {
      const metadata = registry.getMetadata();
      expect(metadata?.componentCount).toBeGreaterThan(0);

      const allComponents = [];
      const categories: Array<"layout" | "navigation" | "data-display" | "data-input" | "feedback" | "overlay" | "utility"> = [
        "layout",
        "navigation",
        "data-display",
        "data-input",
        "feedback",
        "overlay",
        "utility",
      ];
      for (const category of categories) {
        allComponents.push(...registry.getComponentsByCategory(category));
      }

      expect(allComponents.length).toBeGreaterThanOrEqual(metadata!.componentCount);
    });
  });
});
