---
id: project/billing-service/add-billing-event
name: Add Billing Event
description: "Billing service-specific workflow for adding a new billable event type — covers the event schema, processing pipeline, invoice line item generation, and Stripe sync."
category: coding-workflow
scope: project
projects:
  - billing-service
version: "1.0.0"
suggestedTools:
  - get_project_context
  - get_governance_rules
  - get_integration_contract
tags:
  - billing
  - events
  - metering
  - usage-based
---

You are adding a new billable event type to the billing service. This is the most architecturally sensitive feature type in the service — billable events flow through the metering pipeline, affect invoice calculations, and sync to Stripe. Every step must be correct.

## Background

The billing service processes usage-based billing through this pipeline:

```
Event Ingested → Validated → Stored → Aggregated → Invoice Line Item → Stripe Sync
```

Each billable event type needs definitions at every stage of this pipeline.

## Step 1: Define the Event Schema

Add the new event type to `src/domain/billing-events.ts`:

```typescript
// Each event type has a strict schema
interface ApiCallEvent extends BaseBillingEvent {
  type: "api_call";
  payload: {
    endpoint: string;
    method: string;
    responseStatus: number;
    durationMs: number;
    requestSizeBytes: number;
    responseSizeBytes: number;
  };
}
```

**Rules:**
- The event type string must be unique and kebab-cased
- Every payload field must be typed specifically (no `Record<string, any>`)
- Include all fields needed for billing calculation — you can't add fields later without a migration
- Add the new type to the `BillingEvent` union type

## Step 2: Add the Validation Schema

Add a Zod schema in `src/api/events/schemas.ts`:

- Validate every payload field with constraints
- Include `timestamp` validation (must be in the past, not older than 30 days)
- Include `userId` and `organizationId` validation
- Reject events with duplicate idempotency keys

## Step 3: Add the Aggregation Rule

In `src/services/billing/aggregation-rules.ts`, define how this event type aggregates for billing:

```typescript
// Example: API calls aggregate by count per billing period
const apiCallAggregation: AggregationRule = {
  eventType: "api_call",
  method: "count",                    // count | sum | max | unique
  groupBy: ["organizationId"],        // what to group by
  periodicity: "monthly",             // how often to aggregate
  tierThresholds: [                   // pricing tiers
    { upTo: 1000, pricePerUnit: Money.fromCents(0) },      // free tier
    { upTo: 10000, pricePerUnit: Money.fromCents(1) },     // $0.01 per call
    { upTo: null, pricePerUnit: Money.fromCents(0.5) },    // $0.005 per call
  ],
};
```

**Rules:**
- All prices use the Money value object — integer cents, no floats
- Tier thresholds must be contiguous (no gaps)
- The final tier must have `upTo: null` (unbounded)

## Step 4: Add the Invoice Line Item Generator

In `src/services/invoicing/line-item-generators.ts`, define how aggregated data becomes an invoice line item:

- The generator takes aggregated data and produces a line item with description, quantity, unit price, and total
- The total must equal quantity * unit price (verify this in tests — rounding errors are the #1 billing bug)
- Include a human-readable description that appears on the invoice

## Step 5: Test the Full Pipeline

This is the most important step. Test at each stage:

**Event validation tests:**
- Valid event is accepted
- Each invalid field produces a specific validation error
- Duplicate idempotency key is rejected

**Aggregation tests:**
- Events aggregate correctly within a billing period
- Events across periods are separated
- Tier boundaries are handled correctly (edge case: exactly 1000 calls)
- Empty periods produce zero-value aggregations (not missing rows)

**Line item generation tests:**
- Aggregated data produces correct line items
- Tier calculations are exact (use specific numbers, verify pennies)
- Description text is correct for each tier

**End-to-end test:**
- Ingest N events → aggregate → generate invoice → verify total matches expected value
- This test uses real numbers from a pricing scenario the PM has signed off on

## Step 6: Self-Review

- [ ] Event schema covers all fields needed for billing
- [ ] Aggregation handles tier boundaries without off-by-one errors
- [ ] All monetary calculations use Money value objects
- [ ] Invoice line item totals are mathematically exact
- [ ] Idempotency is enforced at ingestion
- [ ] Tests use specific numeric values, not just "is truthy"
- [ ] End-to-end test proves the pipeline produces the correct dollar amount
