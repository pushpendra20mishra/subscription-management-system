# Subscription Management System

A simplified subscription billing system with a mock payment gateway. Users can view plans, subscribe, change plans, cancel, and review invoices. Recurring billing is simulated through the API and UI against a simulated clock.

Design details, schema, proration, retry policy, and trade-offs are in [DECISIONS.md](DECISIONS.md).

## Features

- Subscription plans: Basic, Pro, and Enterprise
- Monthly and yearly billing
- Mock checkout with card details
- Upgrade immediately with proration
- Downgrade at the next renewal
- Cancel immediately or at period end
- Billing cycle simulation
- Failed payments, retries, and past-due handling
- Invoice history with date, amount, status, and description

## Tech Stack

- Backend: Node.js, TypeScript, Express
- Database: PostgreSQL
- Frontend: React, Vite
- Tests: Vitest, Supertest

## Project Structure

```text
backend/src     API, billing rules, mock gateway, database
backend/tests   Domain and API tests
frontend/src    React billing page
```

Imports use the `@/` alias for `src` in each app. The mock gateway never stores a full card number or CVV.

## Getting Started

### Prerequisites

- Node.js 22+
- Docker, or PostgreSQL 16

### Setup with Docker Postgres

```bash
docker compose up -d postgres
copy .env.example .env
npm install
npm run db:migrate
npm run db:seed
npm run dev
```

On macOS or Linux, use `cp .env.example .env` instead of `copy`.

Docker publishes Postgres on host port `5433`. The default `.env.example` already points at that database.

- API: http://localhost:4000
- UI: http://localhost:5173

The API also migrates and seeds on startup.

### Setup with local Postgres

Create a database and user, then point `DATABASE_URL` at it:

```bash
createdb subscription_billing
copy .env.example .env
```

Example `.env` value:

```text
DATABASE_URL=postgres://billing:billing@localhost:5432/subscription_billing
```

Then run `npm install`, `npm run db:migrate`, `npm run db:seed`, and `npm run dev`.

### Useful Scripts

```bash
npm run dev
npm test
npm run typecheck
npm run build
npm run db:reset
```

`npm run db:reset` clears subscriptions, invoices, payment methods, and gateway records, then sets the simulated clock to today's UTC date.

## Using the app

1. Open http://localhost:5173.
2. Open the **Plans** tab, choose monthly or yearly billing, and select a plan.
3. Enter a test card and click **Pay and subscribe**. Confirm the amount before the charge is sent.
4. Use **Subscription** to update the card or cancel, and **Plans** to upgrade or schedule a downgrade. Pay, upgrade, downgrade, cancel, next billing, and Advance 15 days ask for confirmation first.
5. Open **Simulation** and use **Run next billing event** or **Advance 15 days**.
6. Open **Invoices**. Each invoice shows status, amount, description, and date.

While a subscription is past due, the Subscription tab shows **Next retry date** instead of the period end.

A successful checkout creates an active subscription and a paid invoice. A declined card shows an error and does not create a subscription.

## Test cards

Use any future expiry and a 3-digit CVV.

| Card number | Result |
| --- | --- |
| `4242424242424242` | Payment succeeds. |
| `4000000000000002` | Payment always fails. |
| `4000000000000341` | First charge succeeds. Later charges fail. |

Any Luhn-valid card ending in `0002` always fails. Any Luhn-valid card ending in `0341` succeeds once, then fails. `4000000000000002` is the checkout-failure card. `4000000000000341` is the renewal-failure card: subscribe succeeds, the next renewal moves the subscription to past due. A saved card that expires on the simulated clock also fails later charges.

## Domain Rules

- Dates use `YYYY-MM-DD` and clamp month-end, so 31 January plus one month becomes 28 or 29 February. Later renewals keep the original billing day, so 28 February can become 31 March.
- Money is integer cents. Proration rounds each amount to the nearest cent.
- Upgrade proration uses `remainingDays / totalDays`. The unused old-plan amount is credited, the remaining new-plan amount is charged, and the period end stays the same.
- Downgrades set a pending plan and apply at the next renewal.
- Subscription states are `active`, `past_due`, and `cancelled`.
- Failed renewals retry 1, 3, and 5 days after the original failure. A failed third retry cancels the subscription.
- Immediate cancel has no refund. Period-end cancel keeps access until the current period ends.

## Mock Payment Gateway

The gateway lives in `backend/src/gateway`.

- `POST /api/gateway/tokens` accepts card number, expiry, and CVV, then returns a token, last4, and brand.
- Full card numbers and CVV values are never stored.
- `charge` records one result per idempotency key.
- Reusing the same key with the same payload returns the original result and does not charge again.
- Reusing the same key with a different payload returns `409 IDEMPOTENCY_CONFLICT`.

## API

All endpoints are under `http://localhost:4000`.

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/health` | Database health check |
| `GET` | `/api/clock` | Current simulated date |
| `GET` | `/api/plans` | List plans |
| `POST` | `/api/gateway/tokens` | Tokenize a card |
| `POST` | `/api/subscriptions` | Subscribe |
| `GET` | `/api/subscriptions/current` | Current open subscription |
| `GET` | `/api/subscriptions/:id/preview?planId=` | Preview a plan change |
| `POST` | `/api/subscriptions/:id/change-plan` | Upgrade or schedule a downgrade |
| `POST` | `/api/subscriptions/:id/cancel` | Cancel immediately or at period end |
| `PUT` | `/api/payment-method` | Replace the card on file |
| `GET` | `/api/invoices` | Invoice history |
| `POST` | `/api/billing/simulate` | Advance time and process billing |

### Subscribe

`POST /api/subscriptions` requires an `Idempotency-Key` header.

```bash
curl -X POST http://localhost:4000/api/subscriptions \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: checkout-1" \
  -d "{\"planId\":\"plan_basic\",\"billingCycle\":\"monthly\",\"card\":{\"number\":\"4242424242424242\",\"expMonth\":12,\"expYear\":2030,\"cvv\":\"123\"}}"
```

A successful payment returns `201` with the subscription, paid invoice, plan, and payment method last4/brand. A declined card returns `402` and does not create a subscription.

### Plan change

```bash
curl "http://localhost:4000/api/subscriptions/SUBSCRIPTION_ID/preview?planId=plan_pro"

curl -X POST http://localhost:4000/api/subscriptions/SUBSCRIPTION_ID/change-plan \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: upgrade-1" \
  -d "{\"planId\":\"plan_pro\"}"
```

Upgrades take effect immediately and charge a prorated amount. Downgrades set `pendingPlanId` and apply at the next renewal. A failed upgrade payment returns `402` and keeps the current plan.

### Cancel

```bash
curl -X POST http://localhost:4000/api/subscriptions/SUBSCRIPTION_ID/cancel \
  -H "Content-Type: application/json" \
  -d "{\"mode\":\"immediate\"}"
```

`mode` is `immediate` or `period_end`. Immediate cancel ends access at once with no refund. Period-end cancel keeps the subscription active until the current period ends. A past-due cancel is immediate.

### Update card

```bash
curl -X PUT http://localhost:4000/api/payment-method \
  -H "Content-Type: application/json" \
  -d "{\"card\":{\"number\":\"4242424242424242\",\"expMonth\":12,\"expYear\":2030,\"cvv\":\"123\"}}"
```

Plan changes are blocked while a subscription is past due. Updating the card is allowed, and the next retry uses the new card.

### Simulate billing

```bash
curl -X POST http://localhost:4000/api/billing/simulate \
  -H "Content-Type: application/json" \
  -d "{}"
```

Send `{ "days": 15 }` to advance the clock by 15 days, or `{}` to jump to the next billing event. Due renewals, scheduled cancellations, and retries are then processed, including more than one event if the clock jumped past several dates. A successful renewal extends the subscription and writes a paid invoice. A failed renewal moves the subscription to `past_due`.

### Invoices

```bash
curl http://localhost:4000/api/invoices
```

Each invoice includes date, amount, status, and description. Invoices are created for the initial subscription, renewals, proration charges, and failed payment attempts.

## Tests

```bash
npm test
```

The suite covers domain rules, gateway idempotency, checkout success and failure, upgrades, downgrades, cancellation, renewals, retries, automatic cancellation, yearly billing, card updates, month-end billing days, expired cards, and the subscription date labels used by the UI.

## Assumptions

- A single hardcoded demo user is used. Authentication is out of scope.
- Payments go through a mock gateway. No real payment provider is integrated.
- Money is stored in cents.
- The billing cycle stays monthly or yearly for the life of the subscription. Only the plan can change.
- Immediate cancellation and downgrades do not issue refunds.
- The simulated clock is shared by the API and UI.

## Out of Scope

- Real payment providers
- Authentication
- Email or SMS notifications
- Coupons, taxes, and multi-currency

## License

This project is for the machine-test assignment.
