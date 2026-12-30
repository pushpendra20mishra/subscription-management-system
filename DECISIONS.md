# Design Decisions

Notes on schema, billing rules, retries, and trade-offs.

## Schema and relationships

Money is stored as integer cents. Dates that represent a billing day are stored as `DATE` and returned as `YYYY-MM-DD`.

| Table | Role |
| --- | --- |
| `users` | Single hardcoded demo user, `user_demo`. |
| `plans` | Seeded Basic, Pro, and Enterprise prices, ranks, and features. |
| `payment_methods` | Gateway token, last4, brand, and expiry. Full card numbers and CVV values are never stored. |
| `subscriptions` | Current plan, cycle, status, period dates, pending downgrade, cancel flag, and retry fields. |
| `invoices` | Date, amount, status, and description for every payment attempt. `subscription_id` is null when the first checkout payment fails. |
| `invoice_items` | Line items. Upgrade invoices store an unused-plan credit and a remaining-plan charge. |
| `gateway_payment_methods` | Mock gateway tokens and deterministic failure behavior. |
| `gateway_charges` | One charge result per idempotency key. |
| `simulation_clock` | Application-wide current date. All billing logic reads this clock. |
| `api_idempotency` | Replays subscribe and plan-change responses for a repeated `Idempotency-Key`. |

Relationships:

- A user has many payment methods and invoices.
- A user may have many historical subscriptions, but only one open subscription. Open means `active` or `past_due`. This is enforced with a partial unique index.
- A subscription belongs to one plan and one payment method.
- An invoice may belong to one subscription and has one or more invoice items.

`plans.rank` is used to classify a change as an upgrade or a downgrade. Higher rank means a higher plan.

## State model

Subscription status is one of `active`, `past_due`, or `cancelled`.

```text
checkout success          -> active
renewal payment fails     -> past_due
retry payment succeeds    -> active
retries exhausted         -> cancelled
cancel immediately        -> cancelled
cancel at period end      -> stays active until period end, then cancelled
past-due cancel           -> cancelled immediately, retries stop
```

`cancel_at_period_end` is a flag, not a separate status. The subscription remains `active` until the simulated date reaches `current_period_end`.

Illegal transitions are rejected by the domain state machine. A cancelled subscription cannot become active again. A new checkout is required.

## API design

The API is REST and uses a single demo user. There is no authentication.

- Reads are `GET` endpoints for plans, the current subscription, invoices, and the clock.
- Checkout, plan change, cancel, and billing simulation are `POST` endpoints.
- Card replacement is `PUT /api/payment-method`.
- Subscribe and upgrade require an `Idempotency-Key` header so a retried client request does not create a second subscription or a second upgrade charge.

Failed payments return `402`. Conflicting state, such as a second open subscription or a reused idempotency key with a different payload, returns `409`. Validation errors return `400`.

The mock gateway is a separate module. Application code tokenizes a card, then charges the token. Routes never persist the PAN or CVV. Subscribe, upgrade, and renewal charges run in the same database transaction as the subscription and invoice writes, so a failed persist rolls the charge back.

## Proration formula

Upgrades take effect immediately. The current period end date does not change.

```text
totalDays      = periodEnd - periodStart
remainingDays  = max(0, periodEnd - asOfDate)
fraction       = remainingDays / totalDays

unusedCredit   = round(oldPrice * fraction)
remainingCharge = round(newPrice * fraction)
amountDue      = remainingCharge - unusedCredit
```

Each money amount is rounded to the nearest cent independently. If the upgrade payment fails, the user stays on the old plan and a failed proration invoice is stored.

### Worked example

Basic monthly is `$10.00` (1000 cents). Pro monthly is `$30.00` (3000 cents). A monthly subscription starts on `2026-01-01` and ends on `2026-02-01`, so `totalDays = 31`.

On `2026-01-16`, `remainingDays = 16`.

```text
unusedCredit    = round(1000 * 16 / 31) = round(516.129) = 516
remainingCharge = round(3000 * 16 / 31) = round(1548.387) = 1548
amountDue       = 1548 - 516 = 1032 cents = $10.32
```

The upgrade invoice stores two line items: a Basic credit of `-516` and a Pro charge of `1548`. The subscription stays on the same period, `2026-01-01` to `2026-02-01`.

On the first day of the period, the fraction is `1`, so the amount due is the full price difference.

## Downgrade timing

Downgrades take effect at the end of the current billing cycle.

The user has already paid for the current period. Applying the cheaper plan immediately would require a refund or an account credit balance. Scheduling the change with `pending_plan_id` keeps the current cycle intact: the user keeps the current plan until renewal, then the next invoice uses the new plan and price.

This is a deliberate trade-off. The user does not receive unused-time credit on a downgrade. The benefit is simpler money movement and no partial refunds.

Plan changes are blocked while a subscription is `past_due`, and also after cancellation has been scheduled for period end.

## Cancellation

- Immediate cancel sets status to `cancelled` at once. There is no refund for unused days.
- Period-end cancel sets `cancel_at_period_end`. Access continues until the current period ends. Simulation then cancels the subscription and does not charge a renewal.
- Cancel while `past_due` is always immediate, because the renewal payment has already failed.

No refund on immediate cancel is an assumption. It keeps cancellation independent of proration and credit balances.

## Retry and dunning policy

A failed renewal moves the subscription to `past_due` and writes a failed invoice. The current plan stays in place. A pending downgrade remains pending until a renewal or retry payment succeeds.

Retries run 1, 3, and 5 days after the original failure date:

```text
failure on 2026-02-01
retry 1 on 2026-02-02
retry 2 on 2026-02-04
retry 3 on 2026-02-06
```

Each failed retry writes another failed invoice and increments `retry_count`. If the third retry fails, the subscription is cancelled automatically.

A successful retry restores `active`, starts a new period from the original failure date, and clears retry fields. The card on file can be updated while the subscription is past due. The next simulation then charges the new card.

## Mock gateway, failure triggers, and idempotency

The gateway exposes `tokenize` and `charge`.

Failure triggers are determined by the card number at tokenization time:

| Card | Behavior |
| --- | --- |
| `4242424242424242` | Charges succeed. |
| Any valid card ending in `0002` | Every charge fails. |
| Any valid card ending in `0341` | The first charge succeeds. Later charges fail. |

The `0341` card is the renewal-failure demo: checkout succeeds, the next renewal fails, and the subscription becomes past due.

Idempotency:

- Each charge stores the idempotency key, a fingerprint of token plus amount, and the result.
- The same key and the same payload return the original result and do not charge again.
- The same key and a different payload return `409 IDEMPOTENCY_CONFLICT`.
- Renewal charges use a deterministic key: `renewal:{subscriptionId}:{periodStart}:{attempt}`.

Subscribe and plan-change requests also store the API response against `Idempotency-Key`, so a client retry returns the original outcome.

## Billing simulation

The application date comes from `simulation_clock`, not the machine clock.

`POST /api/billing/simulate`:

- `{ "days": 15 }` advances the clock by 15 days, then processes events that are now due.
- `{}` jumps to the next event date, either the period end or the next retry date, then processes due events.

Due-event order:

1. If cancel-at-period-end is set and the period has ended, cancel with no charge.
2. If the subscription is active and the period has ended, apply any pending downgrade and charge the renewal.
3. If the subscription is past due and a retry date has arrived, charge the retry.

A successful renewal extends `current_period_start` to the previous period end and writes a paid invoice. A failed renewal writes a failed invoice and moves the subscription to `past_due`.

## Known limitations

- There is one hardcoded demo user and no login.
- Payments are mocked. No real processor is called.
- The billing cycle cannot be changed after checkout. Only the plan can change.
- Immediate cancel and downgrade do not create refunds or credits.
- Invoice history returns date, amount, status, and description. Line items are stored but not listed by the invoice API.
- The simulated clock is global, which is enough for this single-user demo.
- Currency is USD only. Taxes, coupons, email, and SMS are out of scope.

## Out of scope

- Real payment providers
- Authentication
- Email or SMS notifications
- Coupons, taxes, and multi-currency
