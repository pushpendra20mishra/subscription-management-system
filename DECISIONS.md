# Design Decisions

This file covers the choices behind the billing flow: schema, API, states, proration, retries, and the mock gateway.

## Schema

Money is stored in integer cents. A `$10.00` plan is `1000`. Billing days are `DATE` values and come back as `YYYY-MM-DD`, so the clock does not shift with timezone.

There is one demo user, `user_demo`. The assignment allows that, and login is out of scope.

| Table | What it stores |
| --- | --- |
| `users` | The demo user. |
| `plans` | Basic, Pro, Enterprise. Monthly and yearly prices, rank, features. |
| `payment_methods` | Gateway token, last4, brand, expiry. No full card number or CVV. |
| `subscriptions` | Current plan, cycle, status, period dates, billing day, pending downgrade, cancel flag, retry fields. |
| `invoices` | Date, amount, status, description. `subscription_id` is empty when the first checkout payment fails. |
| `invoice_items` | Line items. An upgrade invoice has a credit line and a charge line. |
| `gateway_payment_methods` | Mock tokens and the card's success/fail behavior. |
| `gateway_charges` | One row per charge idempotency key. |
| `api_idempotency` | Saved subscribe and plan-change responses for a repeated `Idempotency-Key`. |
| `simulation_clock` | The single application date used by billing. |

A user can have many old subscriptions, but only one open one. Open means `active` or `past_due`. That rule is a partial unique index on `user_id`.

`plans.rank` decides upgrade vs downgrade. Basic is 1, Pro is 2, Enterprise is 3.

A few database checks back this up: plan prices must be positive, `last4` must be 4 digits, a period must end after it starts, `retry_count` stays between 0 and 3, and a gateway charge must point at a stored token.

## API

The API is REST and always acts as the demo user.

- `GET /api/plans`, `GET /api/subscriptions/current`, `GET /api/invoices`, `GET /api/clock`
- `POST /api/subscriptions` for checkout
- `POST /api/subscriptions/:id/change-plan` for upgrade or downgrade
- `POST /api/subscriptions/:id/cancel` with `immediate` or `period_end`
- `POST /api/billing/simulate` to move the clock and run due billing
- `PUT /api/payment-method` to replace the card on file

Checkout and plan change need an `Idempotency-Key` header. A declined card returns `402`. A second open subscription, or the same idempotency key with a different body, returns `409`. Bad input returns `400`.

The gateway is a separate module. Checkout sends the card there, gets a token back, then charges the token. PAN and CVV are not stored on the billing side.

Subscribe, upgrade, and renewal write the charge, subscription, and invoice in one transaction. If the subscription insert fails, the charge rolls back with it.

## Subscription states

Status is only `active`, `past_due`, or `cancelled`.

```text
checkout paid              -> active
renewal failed             -> past_due
retry paid                 -> active
third retry failed         -> cancelled
cancel now                 -> cancelled
cancel at period end       -> stays active until the period ends, then cancelled
cancel while past due      -> cancelled immediately, retries stop
```

`cancel_at_period_end` is a flag. The subscription stays `active` until the simulated date reaches `current_period_end`.

A cancelled subscription cannot go back to `active`. The user has to check out again. Illegal transitions are rejected in `backend/src/domain/subscription-state.ts`.

## Proration

Upgrades apply immediately. The period end date stays the same. The user pays only for the unused part of the current cycle.

```text
totalDays       = periodEnd - periodStart
remainingDays   = max(0, periodEnd - today)
fraction        = remainingDays / totalDays

unusedCredit    = round(oldPrice * fraction)
remainingCharge = round(newPrice * fraction)
amountDue       = remainingCharge - unusedCredit
```

Each of those money amounts is rounded to the nearest cent on its own. If the upgrade charge fails, the plan does not change and a failed proration invoice is stored.

Example: Basic monthly is `$10.00`, Pro monthly is `$30.00`. The period is `2026-01-01` to `2026-02-01`, so there are 31 days. On `2026-01-16`, 16 days remain.

```text
unusedCredit    = round(1000 * 16 / 31) = 516
remainingCharge = round(3000 * 16 / 31) = 1548
amountDue       = 1032 cents = $10.32
```

The invoice stores `-516` as the Basic credit and `1548` as the Pro charge. On the first day of the period the fraction is 1, so the user pays the full price difference.

Checkout stores the original billing day. If that day does not exist in a later month, the period ends on the last day of that month, then returns to the original day when it exists. A subscription that starts on 31 January renews to 28 February, then 31 March.

## Downgrade timing

Downgrades wait until the next renewal.

The current cycle is already paid. Switching to the cheaper plan immediately would need a refund or a credit balance. `pending_plan_id` keeps the current plan until renewal, then the next invoice uses the new plan and price.

The cost of this choice is that the user does not get unused-time credit on a downgrade. The gain is that money movement stays simple.

Plan changes are blocked while the subscription is `past_due`, and also after cancel-at-period-end is set. If a pending downgrade is waiting and the renewal payment fails, the current plan and the pending plan both stay as they are until a later payment succeeds.

## Cancellation

Immediate cancel sets status to `cancelled` at once. Unused days are not refunded. That keeps cancel separate from proration.

Cancel at period end sets `cancel_at_period_end` and clears any pending downgrade. Access continues until the period ends. Simulation then cancels the subscription and does not charge a renewal.

If the subscription is already `past_due`, cancel is immediate either way, because the renewal payment has already failed.

## Retry policy

A failed renewal moves the subscription to `past_due` and writes a failed invoice. The current plan stays in place.

Retries run 1, 3, and 5 days after the original failure:

```text
failure on 2026-02-01
retry 1 on 2026-02-02
retry 2 on 2026-02-04
retry 3 on 2026-02-06
```

Each failed retry writes another failed invoice. If the third retry fails, the subscription is cancelled.

A successful retry sets status back to `active`, starts a new period from the original failure date, and clears the retry fields. The card can be updated while past due. The next simulation charges the new card. If the saved card has expired on the simulated clock, the charge fails.

`POST /api/billing/simulate` with `{}` jumps to the next period end or retry date, then processes what is due. `{ "days": 15 }` moves the clock 15 days and then processes due work, including catch-up events if the jump crossed more than one date. Invoice dates use the scheduled billing day, even if the clock jumped past that day. Simulation locks the clock row so two overlapping calls cannot move the date twice.

Due work runs in this order:

1. Cancel if period-end cancel is set and the period has ended. No renewal charge.
2. If the subscription is active and the period has ended, apply any pending downgrade and charge the renewal.
3. If the subscription is past due and a retry date has arrived, charge the retry.

## Mock gateway and idempotency

Cards decide the result at tokenize time:

| Card | Result |
| --- | --- |
| `4242424242424242` | Charges succeed. |
| Any valid card ending in `0002` | Every charge fails. |
| Any valid card ending in `0341` | First charge succeeds. Later charges fail. |

`0002` is the checkout-failure card. `0341` is the renewal-failure card: subscribe works, the next renewal fails, and the subscription becomes past due.

Each charge stores the idempotency key, a fingerprint of token plus amount, and the result.

- Same key and same payload: return the original result, do not charge again.
- Same key and different payload: `409 IDEMPOTENCY_CONFLICT`.
- Renewal keys look like `renewal:{subscriptionId}:{periodStart}:{attempt}`.

Subscribe and plan-change also save the API response against `Idempotency-Key`, so a client retry gets the original outcome. Those writes lock the user or subscription row first, then look up the key, so two in-flight requests with the same key cannot both create a charge.

## Trade-offs and limits

- One hardcoded user, no login.
- Mock payments only.
- Billing cycle cannot change after checkout. Only the plan can change.
- Immediate cancel and downgrade do not create refunds or credits.
- Invoice API returns date, amount, status, and description. Line items are stored, but not listed on that endpoint.
- The simulated clock is global. That is enough for this single-user demo.
- USD only. Taxes, coupons, email, and SMS are out of scope.
