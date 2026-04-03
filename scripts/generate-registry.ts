#!/usr/bin/env npx tsx
// ============================================================================
// Design System Registry Generator
//
// Generates the component-registry.json file from your design system's source
// code. Run this as part of your design system's build pipeline so the
// governance MCP server always has an up-to-date view of available components.
//
// Usage:
//   npx tsx scripts/generate-registry.ts --source /path/to/design-system/src --output design-system/component-registry.json
//
// How it works:
//   1. Scans the design system source for exported components
//   2. Extracts props, variants, and metadata from TypeScript types and JSDoc
//   3. Reads token definitions from the token config file
//   4. Reads design standards from the standards config file
//   5. Assembles everything into the registry JSON format
//
// The generator is designed to be extended. The extraction logic below provides
// the structure — you'll customize the scanning to match your design system's
// specific file layout and documentation conventions.
// ============================================================================

import { readFileSync, writeFileSync, readdirSync, existsSync } from "node:fs";
import { join, basename, resolve } from "node:path";

// --- Configuration ---

interface GeneratorConfig {
  /** Path to the design system source directory */
  sourceDir: string;
  /** Path to the token definitions file (JSON or TS) */
  tokensPath?: string;
  /** Path to the design standards file (JSON) */
  standardsPath?: string;
  /** Output path for the generated registry */
  outputPath: string;
  /** Package name */
  packageName: string;
  /** Package version */
  version: string;
}

function loadConfig(): GeneratorConfig {
  const args = process.argv.slice(2);
  const getArg = (name: string, fallback: string): string => {
    const idx = args.indexOf(`--${name}`);
    return idx !== -1 && args[idx + 1] ? args[idx + 1] : fallback;
  };

  return {
    sourceDir: resolve(getArg("source", "./src/components")),
    tokensPath: getArg("tokens", "./src/tokens/index.json"),
    standardsPath: getArg("standards", "./src/standards.json"),
    outputPath: resolve(getArg("output", "./component-registry.json")),
    packageName: getArg("package", "@yourorg/design-system"),
    version: getArg("version", "0.0.0"),
  };
}

// --- Component Scanning ---

interface ScannedComponent {
  name: string;
  filePath: string;
  description: string;
  props: Array<{
    name: string;
    type: string;
    required: boolean;
    defaultValue?: string;
    description: string;
  }>;
  variants: Array<{ name: string; description: string }>;
  keywords: string[];
  category: string;
  a11y: string[];
  compositionNotes?: string;
  deprecated?: boolean;
  replacedBy?: string;
  usageGuidance: string;
}

/**
 * Scans component source files for metadata.
 *
 * CUSTOMIZE THIS for your design system's structure. This example assumes:
 *   src/components/
 *   ├── Button/
 *   │   ├── Button.tsx          ← component source
 *   │   ├── Button.types.ts     ← prop types
 *   │   └── Button.meta.json    ← keywords, category, a11y, usage guidance
 *   ├── Card/
 *   │   ├── Card.tsx
 *   │   ├── Card.types.ts
 *   │   └── Card.meta.json
 *   └── ...
 *
 * The meta.json file is the simplest integration point. It lets the design
 * system team annotate components with the metadata the governance server needs
 * without changing component source code.
 *
 * For a more advanced setup, you could parse TypeScript AST (using ts-morph
 * or the TypeScript compiler API) to extract props and JSDoc annotations
 * automatically.
 */
function scanComponents(sourceDir: string, packageName: string, version: string): ScannedComponent[] {
  const components: ScannedComponent[] = [];

  if (!existsSync(sourceDir)) {
    console.error(`Source directory not found: ${sourceDir}`);
    return components;
  }

  const dirs = readdirSync(sourceDir, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name);

  for (const dir of dirs) {
    const metaPath = join(sourceDir, dir, `${dir}.meta.json`);

    if (!existsSync(metaPath)) {
      console.warn(`  Skipping ${dir}: no ${dir}.meta.json found`);
      continue;
    }

    try {
      const meta = JSON.parse(readFileSync(metaPath, "utf-8"));

      components.push({
        name: dir,
        filePath: join(sourceDir, dir, `${dir}.tsx`),
        description: meta.description ?? "",
        props: meta.props ?? [],
        variants: meta.variants ?? [],
        keywords: meta.keywords ?? [],
        category: meta.category ?? "utility",
        a11y: meta.a11y ?? [],
        compositionNotes: meta.compositionNotes,
        deprecated: meta.deprecated ?? false,
        replacedBy: meta.replacedBy,
        usageGuidance: meta.usageGuidance ?? "",
      });

      console.log(`  ✓ ${dir}`);
    } catch (err) {
      console.error(`  ✗ ${dir}: failed to parse meta.json:`, err);
    }
  }

  return components;
}

// --- Token Scanning ---

interface ScannedToken {
  name: string;
  category: string;
  value: string;
  description?: string;
  deprecated?: boolean;
  replacedBy?: string;
}

function scanTokens(tokensPath: string): ScannedToken[] {
  if (!existsSync(tokensPath)) {
    console.warn(`Tokens file not found: ${tokensPath}`);
    return [];
  }

  try {
    const raw = JSON.parse(readFileSync(tokensPath, "utf-8"));

    // Supports flat array format or nested category format
    if (Array.isArray(raw)) {
      return raw;
    }

    // Nested format: { color: { primary: { 500: { value: "#xxx", description: "..." } } } }
    const tokens: ScannedToken[] = [];
    function flatten(obj: Record<string, unknown>, prefix: string, category: string) {
      for (const [key, value] of Object.entries(obj)) {
        if (typeof value === "object" && value !== null && "value" in value) {
          const tokenVal = value as Record<string, unknown>;
          tokens.push({
            name: `${prefix}.${key}`,
            category,
            value: String(tokenVal.value),
            description: tokenVal.description as string | undefined,
            deprecated: tokenVal.deprecated as boolean | undefined,
            replacedBy: tokenVal.replacedBy as string | undefined,
          });
        } else if (typeof value === "object" && value !== null) {
          flatten(value as Record<string, unknown>, prefix ? `${prefix}.${key}` : key, category || key);
        }
      }
    }
    flatten(raw, "", "");
    return tokens;
  } catch (err) {
    console.error(`Failed to parse tokens file:`, err);
    return [];
  }
}

// --- Standards Loading ---

function loadStandards(standardsPath: string): Record<string, unknown> | null {
  if (!existsSync(standardsPath)) {
    console.warn(`Standards file not found: ${standardsPath}`);
    return null;
  }

  try {
    return JSON.parse(readFileSync(standardsPath, "utf-8"));
  } catch (err) {
    console.error(`Failed to parse standards file:`, err);
    return null;
  }
}

// --- Main ---

function main() {
  const config = loadConfig();

  console.log(`\nDesign System Registry Generator`);
  console.log(`================================`);
  console.log(`Package: ${config.packageName}@${config.version}`);
  console.log(`Source:  ${config.sourceDir}`);
  console.log(`Output:  ${config.outputPath}\n`);

  console.log(`Scanning components...`);
  const components = scanComponents(config.sourceDir, config.packageName, config.version);
  console.log(`Found ${components.length} components.\n`);

  console.log(`Scanning tokens...`);
  const tokens = config.tokensPath ? scanTokens(config.tokensPath) : [];
  console.log(`Found ${tokens.length} tokens.\n`);

  console.log(`Loading standards...`);
  const standards = config.standardsPath ? loadStandards(config.standardsPath) : {};
  console.log(`Standards ${standards ? "loaded" : "not found — using defaults"}.\n`);

  // Assemble registry
  const registry = {
    packageName: config.packageName,
    version: config.version,
    generatedAt: new Date().toISOString(),
    components: components.map((c) => ({
      name: c.name,
      package: config.packageName,
      importPath: `${config.packageName}/components/${c.name}`,
      version: config.version,
      description: c.description,
      usageGuidance: c.usageGuidance,
      props: c.props,
      variants: c.variants,
      keywords: c.keywords,
      category: c.category,
      a11y: c.a11y,
      compositionNotes: c.compositionNotes,
      deprecated: c.deprecated || undefined,
      replacedBy: c.replacedBy || undefined,
    })),
    tokens,
    standards: standards ?? {
      propNamingConventions: {},
      a11yRequirements: [],
      compositionPatterns: [],
      antiPatterns: [],
      breakpoints: {},
      spacingScale: {},
    },
  };

  writeFileSync(config.outputPath, JSON.stringify(registry, null, 2) + "\n", "utf-8");
  console.log(`Registry written to ${config.outputPath}`);
  console.log(`  ${registry.components.length} components`);
  console.log(`  ${registry.tokens.length} tokens`);
  console.log(`  Generated at ${registry.generatedAt}\n`);
}

main();
