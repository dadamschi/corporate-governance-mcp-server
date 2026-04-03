// ============================================================================
// validate_exception — validates that a governance exception request is
// substantive, complete, and not a lazy bypass.
//
// Called by:
//  - Claude, when a developer asks to skip a governance rule
//  - CI, when scanning PR diffs for @governance-exception comments
//  - Pre-commit hooks, when a developer uses --governance-exception
//
// The validator scores the exception on four dimensions:
//  1. Reason — is it specific to this situation, not generic?
//  2. Impact — does the developer understand the risk?
//  3. Mitigation — is there an alternative safeguard?
//  4. Completeness — are all required fields present and substantive?
//
// Exceptions for non-overridable rules (security) are always rejected.
// ============================================================================

import { z } from "zod";
import type { PolicyStore } from "../stores/policy-store.js";
import type { AuditLogger } from "../stores/audit-logger.js";

export const ValidateExceptionSchema = {
  rule_id: z.string().describe("The governance rule being excepted, e.g. 'quality/no-any-types'"),
  reason: z.string().describe("Why this rule cannot be followed in this specific case"),
  impact: z.string().describe("What risk this exception introduces"),
  mitigation: z.string().describe("What alternative safeguard is in place"),
  expires: z
    .string()
    .optional()
    .describe("When this exception should be revisited — a date (YYYY-MM-DD) or 'permanent'"),
  project: z.string().optional().describe("Which project this exception is in"),
  file_path: z.string().optional().describe("Which file the exception applies to"),
};

interface ExceptionValidationResult {
  approved: boolean;
  score: number;
  maxScore: number;
  findings: ExceptionFinding[];
  formattedComment: string;
}

interface ExceptionFinding {
  field: string;
  status: "pass" | "fail" | "warn";
  message: string;
}

// Patterns that indicate a lazy or insufficient justification
const LAZY_PATTERNS = [
  { pattern: /^(because |it'?s? )?(too )?(hard|difficult|complex|complicated)$/i, label: "difficulty is not a justification" },
  { pattern: /^(no time|deadline|rush|in a hurry|time crunch|time constraint)s?\.?$/i, label: "time pressure is not a justification" },
  { pattern: /^(it works|works fine|doesn'?t matter|not important|whatever|idk|no reason)\.?$/i, label: "dismissive non-reason" },
  { pattern: /^(legacy|tech ?debt|will fix later|todo|fixme|hack)\.?$/i, label: "deferral without a plan is not a justification" },
  { pattern: /^(just because|because I said so|trust me|I know what I'?m doing)\.?$/i, label: "authority is not a justification" },
  { pattern: /^.{0,15}$/i, label: "too short to be substantive" },
  { pattern: /^(n\/a|none|na|nothing|see above|see below|same|ditto|-)\.?$/i, label: "placeholder, not a justification" },
];

// Patterns that indicate a generic, non-specific justification
const GENERIC_PATTERNS = [
  { pattern: /^(this|it|the) (is|was) (needed|required|necessary|unavoidable)\.?$/i, label: "says it's necessary without explaining why" },
  { pattern: /third.?party|external|library|dependency/i, requiresDetail: true, label: "mentions external code but doesn't specify which or why it forces this exception" },
  { pattern: /typescript|type system|types/i, requiresDetail: true, label: "mentions types but doesn't explain the specific type-system limitation" },
];

export function handleValidateException(
  policyStore: PolicyStore,
  auditLogger: AuditLogger
) {
  return async (args: {
    rule_id: string;
    reason: string;
    impact: string;
    mitigation: string;
    expires?: string;
    project?: string;
    file_path?: string;
  }) => {
    const findings: ExceptionFinding[] = [];
    let score = 0;
    const maxScore = 20;

    // ── Check 0: Is this rule even overridable? ────────────────────────
    const resolved = policyStore.getRules("all");
    const rule = resolved.rules.find((r) => r.id === args.rule_id);

    if (rule && !rule.overridable) {
      auditLogger.log("rule_overridden", {
        ruleId: args.rule_id,
        approved: false,
        reason: "non-overridable rule",
        developerReason: args.reason,
      }, args.project);

      return {
        content: [{
          type: "text" as const,
          text:
            `## Exception DENIED\n\n` +
            `**Rule \`${args.rule_id}\` is non-overridable.** This is a ${rule.scope} rule that cannot be ` +
            `excepted at the project or developer level. These rules exist to protect the organization ` +
            `from critical risks.\n\n` +
            `If you believe this rule is wrong for your situation, the process is:\n` +
            `1. Open an issue in the governance repo explaining the case\n` +
            `2. The platform team will review and either adjust the rule or explain why it must stay\n` +
            `3. Do not work around the rule in the meantime`,
        }],
      };
    }

    // ── Check 1: Reason quality (0-6 points) ───────────────────────────
    const reasonResult = scoreField(args.reason, "reason", [
      { check: "not-lazy", fn: (v) => !LAZY_PATTERNS.some((p) => p.pattern.test(v.trim())), points: 2, failMsg: "" },
      { check: "specific", fn: (v) => v.length > 30, points: 2, failMsg: "Reason should be detailed enough to explain the specific constraint (aim for 1-2 sentences)." },
      { check: "contextual", fn: (v) => /\b(because|since|due to|given that|the .+ (requires?|expects?|returns?|accepts?|needs?))\b/i.test(v), points: 2, failMsg: "Reason should explain a causal relationship — what specifically forces this exception." },
    ]);
    findings.push(...reasonResult.findings);
    score += reasonResult.score;

    // Check for lazy patterns and provide specific feedback
    for (const lazy of LAZY_PATTERNS) {
      if (lazy.pattern.test(args.reason.trim())) {
        findings.push({ field: "reason", status: "fail", message: `Rejected: ${lazy.label}. Explain the specific technical constraint that makes the rule inapplicable here.` });
        break;
      }
    }

    // ── Check 2: Impact quality (0-5 points) ───────────────────────────
    const impactResult = scoreField(args.impact, "impact", [
      { check: "not-lazy", fn: (v) => !LAZY_PATTERNS.some((p) => p.pattern.test(v.trim())), points: 2, failMsg: "" },
      { check: "specific-risk", fn: (v) => v.length > 20, points: 1, failMsg: "Impact should describe what could go wrong because of this exception." },
      { check: "acknowledges-risk", fn: (v) => /\b(risk|could|might|if|when|potential|vulnerable|expose|degrade|weaken)\b/i.test(v), points: 2, failMsg: "Impact should acknowledge the actual risk this exception creates — even if it's low." },
    ]);
    findings.push(...impactResult.findings);
    score += impactResult.score;

    // ── Check 3: Mitigation quality (0-5 points) ───────────────────────
    const mitigationResult = scoreField(args.mitigation, "mitigation", [
      { check: "not-lazy", fn: (v) => !LAZY_PATTERNS.some((p) => p.pattern.test(v.trim())), points: 2, failMsg: "" },
      { check: "actionable", fn: (v) => v.length > 20, points: 1, failMsg: "Mitigation should describe a concrete alternative safeguard." },
      { check: "specific-action", fn: (v) => /\b(instead|alternatively|we (will|are|have)|added|using|covered by|validated|tested|reviewed|manually)\b/i.test(v), points: 2, failMsg: "Mitigation should describe a specific action taken to offset the risk — not just intentions." },
    ]);
    findings.push(...mitigationResult.findings);
    score += mitigationResult.score;

    // ── Check 4: Expiration (0-4 points) ───────────────────────────────
    if (!args.expires) {
      findings.push({ field: "expires", status: "warn", message: "No expiration set. Exceptions should be revisited — add a review date or explain why this is permanent." });
      score += 1; // Partial credit for having everything else
    } else if (args.expires === "permanent") {
      // Permanent is OK but needs the reason to justify it
      if (args.reason.length > 50) {
        findings.push({ field: "expires", status: "pass", message: "Permanent exception — will be reviewed during governance audits." });
        score += 3;
      } else {
        findings.push({ field: "expires", status: "warn", message: "Permanent exception requires a thorough justification. Expand the reason." });
        score += 1;
      }
    } else if (/^\d{4}-\d{2}-\d{2}$/.test(args.expires)) {
      const expDate = new Date(args.expires);
      const now = new Date();
      if (expDate <= now) {
        findings.push({ field: "expires", status: "fail", message: "Expiration date is in the past. Set a future review date." });
      } else {
        findings.push({ field: "expires", status: "pass", message: `Exception expires ${args.expires}. Will be flagged for review.` });
        score += 4;
      }
    } else {
      findings.push({ field: "expires", status: "fail", message: "Expiration must be a date (YYYY-MM-DD) or 'permanent'." });
    }

    // ── Determine approval ─────────────────────────────────────────────
    const approved = score >= 14; // 70% of max score
    const hasAnyFail = findings.some((f) => f.status === "fail");
    const finalApproved = approved && !hasAnyFail;

    // ── Format the comment for code insertion ──────────────────────────
    const formattedComment = formatExceptionComment(args, finalApproved, score, maxScore);

    // ── Audit ──────────────────────────────────────────────────────────
    auditLogger.log("rule_overridden", {
      ruleId: args.rule_id,
      approved: finalApproved,
      score,
      maxScore,
      reason: args.reason,
      impact: args.impact,
      mitigation: args.mitigation,
      expires: args.expires,
      filePath: args.file_path,
    }, args.project);

    // ── Build response ─────────────────────────────────────────────────
    const lines: string[] = [];

    if (finalApproved) {
      lines.push(`## Exception APPROVED (Score: ${score}/${maxScore})\n`);
      lines.push(`Rule \`${args.rule_id}\` can be excepted with the following comment.\n`);
      lines.push("**Insert this comment directly above the excepted code:**\n");
      lines.push("```typescript");
      lines.push(formattedComment);
      lines.push("```\n");
      lines.push("This exception will be visible during code review and tracked in governance audits.");
    } else {
      lines.push(`## Exception NOT APPROVED (Score: ${score}/${maxScore}, need 14/${maxScore})\n`);
      lines.push(`The justification for excepting \`${args.rule_id}\` is not sufficient.\n`);
      lines.push("**Issues to address:**\n");
      for (const f of findings.filter((f) => f.status === "fail")) {
        lines.push(`- **${f.field}**: ${f.message}`);
      }
      for (const f of findings.filter((f) => f.status === "warn")) {
        lines.push(`- **${f.field}** (warning): ${f.message}`);
      }
      lines.push("\n**What makes a good exception:**");
      lines.push("- **Reason**: A specific technical constraint — name the library, API, or system limitation.");
      lines.push("- **Impact**: What could go wrong — even if the risk is low, name it.");
      lines.push("- **Mitigation**: What you're doing instead — a specific action, not an intention.");
      lines.push("- **Expires**: When to revisit this — a date or 'permanent' with justification.");
    }

    return {
      content: [{ type: "text" as const, text: lines.join("\n") }],
    };
  };
}

// --- Scoring helpers --------------------------------------------------------

interface ScoreCheck {
  check: string;
  fn: (value: string) => boolean;
  points: number;
  failMsg: string;
}

function scoreField(
  value: string,
  fieldName: string,
  checks: ScoreCheck[]
): { score: number; findings: ExceptionFinding[] } {
  let score = 0;
  const findings: ExceptionFinding[] = [];

  for (const check of checks) {
    if (check.fn(value)) {
      score += check.points;
    } else if (check.failMsg) {
      findings.push({ field: fieldName, status: "fail", message: check.failMsg });
    }
  }

  return { score, findings };
}

// --- Comment formatting -----------------------------------------------------

function formatExceptionComment(
  args: {
    rule_id: string;
    reason: string;
    impact: string;
    mitigation: string;
    expires?: string;
  },
  approved: boolean,
  score: number,
  maxScore: number
): string {
  const lines = [
    `// @governance-exception ${args.rule_id}`,
    `// Reason: ${args.reason}`,
    `// Impact: ${args.impact}`,
    `// Mitigation: ${args.mitigation}`,
    `// Expires: ${args.expires ?? "not set"}`,
    `// Score: ${score}/${maxScore} | ${approved ? "APPROVED" : "PENDING REVIEW"}`,
  ];
  return lines.join("\n");
}
