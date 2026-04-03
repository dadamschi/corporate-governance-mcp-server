// ============================================================================
// generate-contract.ts — generates a governance contract JSON file from an
// OpenAPI specification.
//
// Usage:
//   npx tsx scripts/generate-contract.ts \
//     --spec /path/to/openapi.yaml \
//     --output contracts/user-service.json \
//     --auth '{"type": "internal-mtls", "details": "Service-to-service calls use mTLS..."}'
//
// The generator reads the OpenAPI spec and produces a contract JSON file
// compatible with the governance MCP server's `get_integration_contract` tool.
//
// What it extracts automatically:
//   - Service name (from info.title)
//   - Version (from info.version)
//   - Base URL (from servers[0].url)
//   - Endpoints (from paths — method, path, description, request/response bodies)
//   - Data models (from components.schemas)
//   - Error codes (from responses with 4xx/5xx status codes)
//
// What still requires manual curation:
//   - auth.details — prose explanation of how to authenticate (passed via --auth)
//   - Any cross-service context not captured in the spec
//
// Supported input formats: JSON (.json) and YAML (.yaml, .yml)
// ============================================================================

import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, extname } from "node:path";

// ---------------------------------------------------------------------------
// CLI argument parsing
// ---------------------------------------------------------------------------

interface CliArgs {
  spec: string;
  output: string;
  auth?: string;
}

function parseArgs(): CliArgs {
  const args = process.argv.slice(2);
  const parsed: Record<string, string> = {};

  for (let i = 0; i < args.length; i++) {
    if (args[i].startsWith("--") && i + 1 < args.length) {
      parsed[args[i].slice(2)] = args[i + 1];
      i++;
    }
  }

  if (!parsed.spec || !parsed.output) {
    console.error("Usage: npx tsx scripts/generate-contract.ts --spec <path> --output <path> [--auth <json>]");
    process.exit(1);
  }

  return {
    spec: parsed.spec,
    output: parsed.output,
    auth: parsed.auth,
  };
}

// ---------------------------------------------------------------------------
// OpenAPI parsing (supports JSON; YAML requires js-yaml as optional dep)
// ---------------------------------------------------------------------------

function loadSpec(specPath: string): any {
  const raw = readFileSync(specPath, "utf-8");
  const ext = extname(specPath).toLowerCase();

  if (ext === ".json") {
    return JSON.parse(raw);
  }

  if (ext === ".yaml" || ext === ".yml") {
    // Try to load js-yaml dynamically — it's an optional dependency
    try {
      const yaml = require("js-yaml");
      return yaml.load(raw);
    } catch {
      console.error(
        "YAML specs require the js-yaml package. Install it with: npm install --save-dev js-yaml"
      );
      process.exit(1);
    }
  }

  throw new Error(`Unsupported spec format: ${ext}. Use .json, .yaml, or .yml`);
}

// ---------------------------------------------------------------------------
// Schema-to-TypeScript conversion (lightweight, for display purposes)
// ---------------------------------------------------------------------------

function schemaToTypeString(schema: any, schemas: Record<string, any> = {}, indent = 0): string {
  if (!schema) return "unknown";

  // Handle $ref
  if (schema.$ref) {
    const refName = schema.$ref.split("/").pop();
    return refName ?? "unknown";
  }

  // Handle allOf/oneOf/anyOf
  if (schema.allOf) {
    return schema.allOf.map((s: any) => schemaToTypeString(s, schemas, indent)).join(" & ");
  }
  if (schema.oneOf || schema.anyOf) {
    const variants = (schema.oneOf || schema.anyOf);
    return variants.map((s: any) => schemaToTypeString(s, schemas, indent)).join(" | ");
  }

  // Handle enum
  if (schema.enum) {
    return schema.enum.map((v: any) => `'${v}'`).join(" | ");
  }

  // Primitive types
  if (schema.type === "string") return schema.format ? `string // ${schema.format}` : "string";
  if (schema.type === "integer" || schema.type === "number") return "number";
  if (schema.type === "boolean") return "boolean";

  // Array
  if (schema.type === "array") {
    const itemType = schemaToTypeString(schema.items, schemas, indent);
    return `${itemType}[]`;
  }

  // Object
  if (schema.type === "object" || schema.properties) {
    const pad = "  ".repeat(indent + 1);
    const closePad = "  ".repeat(indent);
    const props = Object.entries(schema.properties ?? {}).map(([key, val]: [string, any]) => {
      const required = schema.required?.includes(key);
      const type = schemaToTypeString(val, schemas, indent + 1);
      const desc = val.description ? ` // ${val.description}` : "";
      return `${pad}${key}${required ? "" : "?"}: ${type};${desc}`;
    });
    return `{\n${props.join("\n")}\n${closePad}}`;
  }

  return "unknown";
}

// ---------------------------------------------------------------------------
// Contract generation
// ---------------------------------------------------------------------------

interface ContractEndpoint {
  method: string;
  path: string;
  description: string;
  requestBody?: string;
  responseBody?: string;
  errorResponses?: string[];
}

interface ContractModel {
  name: string;
  description: string;
  schema: string;
}

interface ContractErrorCode {
  code: string;
  httpStatus: number;
  description: string;
}

interface Contract {
  service: string;
  version: string;
  baseUrl: string;
  auth: { type: string; details: string };
  endpoints: ContractEndpoint[];
  models: ContractModel[];
  errorCodes: ContractErrorCode[];
}

function generateContract(spec: any, authOverride?: string): Contract {
  const schemas = spec.components?.schemas ?? {};

  // --- Basic metadata ---
  const service = (spec.info?.title ?? "unknown-service")
    .toLowerCase()
    .replace(/\s+/g, "-")
    .replace(/[^a-z0-9-]/g, "");
  const version = spec.info?.version ?? "1.0.0";
  const baseUrl = spec.servers?.[0]?.url ?? "https://api.internal.yourorg.com";

  // --- Auth ---
  let auth = { type: "bearer" as string, details: "Authentication details not specified in the OpenAPI spec. Contact the service team." };
  if (authOverride) {
    try {
      auth = JSON.parse(authOverride);
    } catch {
      console.warn("Warning: --auth value is not valid JSON, using default auth block.");
    }
  } else if (spec.components?.securitySchemes) {
    const firstScheme = Object.values(spec.components.securitySchemes)[0] as any;
    if (firstScheme) {
      auth.type = firstScheme.type === "http" && firstScheme.scheme === "bearer" ? "bearer" :
                  firstScheme.type === "apiKey" ? "api-key" :
                  firstScheme.type === "oauth2" ? "oauth" : firstScheme.type;
      auth.details = firstScheme.description ?? auth.details;
    }
  }

  // --- Endpoints ---
  const endpoints: ContractEndpoint[] = [];
  const errorCodesMap = new Map<string, ContractErrorCode>();

  for (const [path, methods] of Object.entries(spec.paths ?? {})) {
    for (const [method, operation] of Object.entries(methods as Record<string, any>)) {
      if (["get", "post", "put", "patch", "delete"].indexOf(method) === -1) continue;

      const ep: ContractEndpoint = {
        method: method.toUpperCase(),
        path,
        description: operation.summary || operation.description || "",
      };

      // Request body
      const reqContent = operation.requestBody?.content;
      if (reqContent) {
        const jsonSchema = reqContent["application/json"]?.schema;
        if (jsonSchema) {
          ep.requestBody = schemaToTypeString(jsonSchema, schemas);
        }
      }

      // Success response body (2xx)
      const successKey = Object.keys(operation.responses ?? {}).find((k) => k.startsWith("2"));
      if (successKey) {
        const successContent = operation.responses[successKey]?.content;
        if (successContent) {
          const jsonSchema = successContent["application/json"]?.schema;
          if (jsonSchema) {
            ep.responseBody = schemaToTypeString(jsonSchema, schemas);
          }
        }
      }

      // Error responses (4xx, 5xx)
      const errors: string[] = [];
      for (const [statusCode, response] of Object.entries(operation.responses ?? {})) {
        const status = parseInt(statusCode, 10);
        if (status >= 400) {
          const desc = (response as any).description || "";
          const code = desc.split(/[\s.,:]+/)[0]?.toUpperCase() || `ERROR_${status}`;
          errors.push(`${code} (${status}): ${desc}`);

          if (!errorCodesMap.has(code)) {
            errorCodesMap.set(code, { code, httpStatus: status, description: desc });
          }
        }
      }
      if (errors.length > 0) {
        ep.errorResponses = errors;
      }

      endpoints.push(ep);
    }
  }

  // --- Models ---
  const models: ContractModel[] = [];
  for (const [name, schema] of Object.entries(schemas)) {
    models.push({
      name,
      description: (schema as any).description || `${name} data model`,
      schema: `interface ${name} ${schemaToTypeString(schema as any, schemas)}`,
    });
  }

  return {
    service,
    version,
    baseUrl,
    auth,
    endpoints,
    models,
    errorCodes: Array.from(errorCodesMap.values()),
  };
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

const args = parseArgs();
const spec = loadSpec(args.spec);
const contract = generateContract(spec, args.auth);

mkdirSync(dirname(args.output), { recursive: true });
writeFileSync(args.output, JSON.stringify(contract, null, 2) + "\n", "utf-8");

console.log(`Generated contract for "${contract.service}" v${contract.version}`);
console.log(`  Endpoints: ${contract.endpoints.length}`);
console.log(`  Models: ${contract.models.length}`);
console.log(`  Error codes: ${contract.errorCodes.length}`);
console.log(`  Output: ${args.output}`);

if (contract.auth.details.includes("not specified")) {
  console.log("\n  ⚠ Auth details were not found in the spec. Pass --auth to provide them:");
  console.log(`    --auth '{"type": "internal-mtls", "details": "Service-to-service calls use mTLS..."}'`);
}
