---
id: team/payments/stripe-integration
name: Stripe Integration Workflow
description: "Payments team workflow for building features that integrate with Stripe — covers API calls, webhook handling, idempotency, and error mapping."
category: coding-workflow
scope: team
teams:
  - payments
version: "1.1.0"
suggestedTools:
  - get_project_context
  - get_governance_rules
  - check_dependency
tags:
  - stripe
  - payments
  - webhooks
  - integration
---

You are building a feature that integrates with Stripe. The payments team has specific patterns for Stripe work that prevent common and costly bugs. Follow these instructions.

## Critical Rules

These are non-negotiable for any Stripe-related code:

1. **Never import Stripe directly in services.** All Stripe calls go through `src/integrations/stripe-client.ts`. This centralizes error handling, idempotency, and API version management.

2. **All Stripe calls must be idempotent.** Every API call that creates or modifies Stripe resources must include an idempotency key. The stripe-client generates these from a combination of operation name + business entity ID.

3. **All monetary values are integer cents.** Stripe expects cents. Our domain uses cents. There is never a reason to use floating-point for money. Use the `Money` value object from `src/domain/money.ts`.

4. **Webhook handlers must be re-entrant.** The same webhook event can be delivered multiple times. Your handler must check whether the action has already been applied before applying it again.

## Building a New Stripe Feature

### Step 1: Add the Stripe Client Method

Add your new Stripe API call to `src/integrations/stripe-client.ts`:

```typescript
// Pattern to follow:
async createPaymentIntent(params: {
  amount: Money;
  currency: string;
  customerId: string;
  metadata: Record<string, string>;
}): Promise<StripePaymentIntent> {
  const idempotencyKey = this.generateKey("create-pi", params.customerId, params.amount.cents);

  try {
    const result = await this.stripe.paymentIntents.create(
      {
        amount: params.amount.cents,
        currency: params.currency,
        customer: params.customerId,
        metadata: params.metadata,
      },
      { idempotencyKey }
    );
    return this.mapPaymentIntent(result);
  } catch (err) {
    throw this.mapStripeError(err, "createPaymentIntent");
  }
}
```

Key points:
- Accept domain types as input (Money, not number)
- Return mapped domain types, not raw Stripe objects
- The `mapStripeError` method converts Stripe errors into our domain error hierarchy
- Idempotency keys are deterministic, not random UUIDs

### Step 2: Add the Service Logic

Business logic goes in the service layer. The service calls the stripe-client, not Stripe directly.

```typescript
// Service method uses the client, handles business logic
async processPayment(orderId: string, userId: string): Promise<PaymentResult> {
  const order = await this.orderRepo.getById(orderId);
  if (!order) throw new OrderNotFoundError(orderId);

  if (order.status !== "pending_payment") {
    throw new InvalidOrderStateError(orderId, order.status, "pending_payment");
  }

  const customer = await this.stripeClient.getOrCreateCustomer(userId);
  const intent = await this.stripeClient.createPaymentIntent({
    amount: order.total,
    currency: "usd",
    customerId: customer.id,
    metadata: { orderId, userId },
  });

  await this.orderRepo.updatePaymentStatus(orderId, "processing", intent.id);

  return { intentId: intent.id, clientSecret: intent.clientSecret };
}
```

### Step 3: Handle the Webhook

Webhook handlers are in `src/api/webhooks/`. Follow this pattern:

```typescript
// Webhook handler pattern
async handlePaymentIntentSucceeded(event: StripeEvent): Promise<void> {
  const intent = event.data.object as StripePaymentIntent;
  const orderId = intent.metadata.orderId;

  // Idempotency check — has this event already been processed?
  const order = await this.orderRepo.getById(orderId);
  if (order.paymentStatus === "completed") {
    // Already processed. Log and return.
    this.logger.info("Duplicate webhook, already processed", { orderId, eventId: event.id });
    return;
  }

  // Process the event
  await this.orderRepo.updatePaymentStatus(orderId, "completed", intent.id);
  await this.notificationService.sendPaymentConfirmation(orderId);

  this.logger.info("Payment completed", { orderId, intentId: intent.id });
}
```

Key points:
- Always check for duplicate processing first
- Wrap multi-step operations in a transaction where possible
- Log the event ID for debugging
- Never trust webhook data for amounts — verify against your database

### Step 4: Test Everything

**Service tests:**
- Mock the stripe-client (not the Stripe SDK directly)
- Test the happy path end-to-end
- Test what happens when Stripe returns each type of error (card_error, api_error, idempotency_error)
- Test the invalid order state path

**Webhook tests:**
- Test successful processing
- Test duplicate delivery (same event twice)
- Test with missing metadata
- Test with mismatched amounts (between webhook data and your database)

## Common Mistakes to Avoid

- **Don't retry Stripe calls in application code.** The stripe-client handles retries with exponential backoff. Adding another retry layer causes duplicate charges.
- **Don't log full Stripe objects.** They contain sensitive data (card details, customer PII). Log only IDs and status fields.
- **Don't assume webhook ordering.** `payment_intent.succeeded` can arrive before `payment_intent.created`. Your handler must handle both orderings.
