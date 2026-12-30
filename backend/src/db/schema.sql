CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL CONSTRAINT users_name_not_blank CHECK (length(trim(name)) > 0),
  email TEXT NOT NULL UNIQUE CONSTRAINT users_email_format CHECK (position('@' IN email) > 1)
);

CREATE TABLE IF NOT EXISTS plans (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL CONSTRAINT plans_name_key UNIQUE CONSTRAINT plans_name_not_blank CHECK (length(trim(name)) > 0),
  monthly_price_cents INTEGER NOT NULL CONSTRAINT plans_monthly_price_positive CHECK (monthly_price_cents > 0),
  yearly_price_cents INTEGER NOT NULL CONSTRAINT plans_yearly_price_positive CHECK (yearly_price_cents > 0),
  project_limit INTEGER CONSTRAINT plans_project_limit_positive CHECK (project_limit IS NULL OR project_limit > 0),
  features_json TEXT NOT NULL CONSTRAINT plans_features_not_blank CHECK (length(trim(features_json)) > 0),
  rank INTEGER NOT NULL CONSTRAINT plans_rank_key UNIQUE CONSTRAINT plans_rank_positive CHECK (rank > 0),
  sort_order INTEGER NOT NULL CONSTRAINT plans_sort_order_key UNIQUE CONSTRAINT plans_sort_order_positive CHECK (sort_order > 0)
);

CREATE TABLE IF NOT EXISTS payment_methods (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  gateway_token TEXT NOT NULL CONSTRAINT payment_methods_gateway_token_key UNIQUE,
  last4 TEXT NOT NULL CONSTRAINT payment_methods_last4_format CHECK (last4 ~ '^[0-9]{4}$'),
  brand TEXT NOT NULL CONSTRAINT payment_methods_brand_allowed CHECK (brand IN ('visa', 'mastercard', 'amex', 'unknown')),
  exp_month INTEGER NOT NULL CONSTRAINT payment_methods_exp_month_range CHECK (exp_month BETWEEN 1 AND 12),
  exp_year INTEGER NOT NULL CONSTRAINT payment_methods_exp_year_range CHECK (exp_year BETWEEN 2000 AND 2100),
  created_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE IF NOT EXISTS subscriptions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  plan_id TEXT NOT NULL REFERENCES plans(id),
  billing_cycle TEXT NOT NULL CHECK (billing_cycle IN ('monthly', 'yearly')),
  status TEXT NOT NULL CHECK (status IN ('active', 'past_due', 'cancelled')),
  current_period_start DATE NOT NULL,
  current_period_end DATE NOT NULL,
  cancel_at_period_end BOOLEAN NOT NULL DEFAULT FALSE,
  pending_plan_id TEXT REFERENCES plans(id),
  retry_count INTEGER NOT NULL DEFAULT 0 CONSTRAINT subscriptions_retry_count_range CHECK (retry_count BETWEEN 0 AND 3),
  renewal_failed_on DATE,
  next_retry_at DATE,
  payment_method_id TEXT NOT NULL REFERENCES payment_methods(id),
  cancelled_at DATE,
  billing_anchor_day INTEGER NOT NULL DEFAULT 1 CONSTRAINT subscriptions_billing_anchor_day_range CHECK (billing_anchor_day BETWEEN 1 AND 31),
  created_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL,
  CONSTRAINT subscriptions_period_order CHECK (current_period_end > current_period_start)
);

CREATE UNIQUE INDEX IF NOT EXISTS subscriptions_one_open_per_user
  ON subscriptions(user_id)
  WHERE status IN ('active', 'past_due');

CREATE TABLE IF NOT EXISTS invoices (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  subscription_id TEXT REFERENCES subscriptions(id),
  type TEXT NOT NULL CONSTRAINT invoices_type_allowed CHECK (type IN ('subscription_create', 'renewal', 'proration', 'payment_attempt')),
  status TEXT NOT NULL CHECK (status IN ('paid', 'failed')),
  amount_cents INTEGER NOT NULL CONSTRAINT invoices_amount_non_negative CHECK (amount_cents >= 0),
  currency TEXT NOT NULL CONSTRAINT invoices_currency_usd CHECK (currency = 'USD'),
  description TEXT NOT NULL CONSTRAINT invoices_description_not_blank CHECK (length(trim(description)) > 0),
  created_at TIMESTAMPTZ NOT NULL,
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS invoice_items (
  id TEXT PRIMARY KEY,
  invoice_id TEXT NOT NULL REFERENCES invoices(id),
  description TEXT NOT NULL CONSTRAINT invoice_items_description_not_blank CHECK (length(trim(description)) > 0),
  amount_cents INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS gateway_payment_methods (
  token TEXT PRIMARY KEY,
  last4 TEXT NOT NULL CONSTRAINT gateway_payment_methods_last4_format CHECK (last4 ~ '^[0-9]{4}$'),
  brand TEXT NOT NULL CONSTRAINT gateway_payment_methods_brand_allowed CHECK (brand IN ('visa', 'mastercard', 'amex', 'unknown')),
  behavior TEXT NOT NULL CONSTRAINT gateway_payment_methods_behavior_allowed CHECK (behavior IN ('success', 'always_fail', 'fail_after_first')),
  successful_charges INTEGER NOT NULL DEFAULT 0 CONSTRAINT gateway_payment_methods_successful_charges_non_negative CHECK (successful_charges >= 0),
  exp_month INTEGER NOT NULL DEFAULT 12 CONSTRAINT gateway_payment_methods_exp_month_range CHECK (exp_month BETWEEN 1 AND 12),
  exp_year INTEGER NOT NULL DEFAULT 2030 CONSTRAINT gateway_payment_methods_exp_year_range CHECK (exp_year BETWEEN 2000 AND 2100),
  created_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE IF NOT EXISTS gateway_charges (
  id TEXT PRIMARY KEY,
  idempotency_key TEXT NOT NULL UNIQUE,
  request_fingerprint TEXT NOT NULL,
  amount_cents INTEGER NOT NULL CONSTRAINT gateway_charges_amount_non_negative CHECK (amount_cents >= 0),
  payment_method_token TEXT NOT NULL CONSTRAINT gateway_charges_payment_method_token_fkey REFERENCES gateway_payment_methods(token),
  status TEXT NOT NULL CHECK (status IN ('succeeded', 'failed')),
  failure_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE IF NOT EXISTS simulation_clock (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  as_of_date DATE NOT NULL
);

CREATE TABLE IF NOT EXISTS api_idempotency (
  idempotency_key TEXT PRIMARY KEY,
  request_fingerprint TEXT NOT NULL,
  response_status INTEGER NOT NULL CONSTRAINT api_idempotency_status_range CHECK (response_status BETWEEN 100 AND 599),
  response_body JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL
);

-- Existing databases keep old tables because of CREATE TABLE IF NOT EXISTS.
-- These statements add the same constraints when they are missing.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'users_name_not_blank') THEN
    ALTER TABLE users ADD CONSTRAINT users_name_not_blank CHECK (length(trim(name)) > 0);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'users_email_format') THEN
    ALTER TABLE users ADD CONSTRAINT users_email_format CHECK (position('@' IN email) > 1);
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'plans_name_key') THEN
    ALTER TABLE plans ADD CONSTRAINT plans_name_key UNIQUE (name);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'plans_name_not_blank') THEN
    ALTER TABLE plans ADD CONSTRAINT plans_name_not_blank CHECK (length(trim(name)) > 0);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'plans_monthly_price_positive') THEN
    ALTER TABLE plans ADD CONSTRAINT plans_monthly_price_positive CHECK (monthly_price_cents > 0);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'plans_yearly_price_positive') THEN
    ALTER TABLE plans ADD CONSTRAINT plans_yearly_price_positive CHECK (yearly_price_cents > 0);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'plans_project_limit_positive') THEN
    ALTER TABLE plans ADD CONSTRAINT plans_project_limit_positive CHECK (project_limit IS NULL OR project_limit > 0);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'plans_features_not_blank') THEN
    ALTER TABLE plans ADD CONSTRAINT plans_features_not_blank CHECK (length(trim(features_json)) > 0);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'plans_rank_key') THEN
    ALTER TABLE plans ADD CONSTRAINT plans_rank_key UNIQUE (rank);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'plans_rank_positive') THEN
    ALTER TABLE plans ADD CONSTRAINT plans_rank_positive CHECK (rank > 0);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'plans_sort_order_key') THEN
    ALTER TABLE plans ADD CONSTRAINT plans_sort_order_key UNIQUE (sort_order);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'plans_sort_order_positive') THEN
    ALTER TABLE plans ADD CONSTRAINT plans_sort_order_positive CHECK (sort_order > 0);
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'payment_methods_gateway_token_key') THEN
    ALTER TABLE payment_methods ADD CONSTRAINT payment_methods_gateway_token_key UNIQUE (gateway_token);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'payment_methods_last4_format') THEN
    ALTER TABLE payment_methods ADD CONSTRAINT payment_methods_last4_format CHECK (last4 ~ '^[0-9]{4}$');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'payment_methods_brand_allowed') THEN
    ALTER TABLE payment_methods ADD CONSTRAINT payment_methods_brand_allowed CHECK (brand IN ('visa', 'mastercard', 'amex', 'unknown'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'payment_methods_exp_month_range') THEN
    ALTER TABLE payment_methods ADD CONSTRAINT payment_methods_exp_month_range CHECK (exp_month BETWEEN 1 AND 12);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'payment_methods_exp_year_range') THEN
    ALTER TABLE payment_methods ADD CONSTRAINT payment_methods_exp_year_range CHECK (exp_year BETWEEN 2000 AND 2100);
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'subscriptions_retry_count_range') THEN
    ALTER TABLE subscriptions ADD CONSTRAINT subscriptions_retry_count_range CHECK (retry_count BETWEEN 0 AND 3);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'subscriptions_period_order') THEN
    ALTER TABLE subscriptions ADD CONSTRAINT subscriptions_period_order CHECK (current_period_end > current_period_start);
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'subscriptions' AND column_name = 'billing_anchor_day'
  ) THEN
    ALTER TABLE subscriptions ADD COLUMN billing_anchor_day INTEGER;
    UPDATE subscriptions SET billing_anchor_day = EXTRACT(DAY FROM current_period_start)::integer;
    ALTER TABLE subscriptions ALTER COLUMN billing_anchor_day SET DEFAULT 1;
    ALTER TABLE subscriptions ALTER COLUMN billing_anchor_day SET NOT NULL;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'subscriptions_billing_anchor_day_range') THEN
    ALTER TABLE subscriptions ADD CONSTRAINT subscriptions_billing_anchor_day_range CHECK (billing_anchor_day BETWEEN 1 AND 31);
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'invoices_type_allowed') THEN
    ALTER TABLE invoices ADD CONSTRAINT invoices_type_allowed CHECK (type IN ('subscription_create', 'renewal', 'proration', 'payment_attempt'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'invoices_amount_non_negative') THEN
    ALTER TABLE invoices ADD CONSTRAINT invoices_amount_non_negative CHECK (amount_cents >= 0);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'invoices_currency_usd') THEN
    ALTER TABLE invoices ADD CONSTRAINT invoices_currency_usd CHECK (currency = 'USD');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'invoices_description_not_blank') THEN
    ALTER TABLE invoices ADD CONSTRAINT invoices_description_not_blank CHECK (length(trim(description)) > 0);
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'invoice_items_description_not_blank') THEN
    ALTER TABLE invoice_items ADD CONSTRAINT invoice_items_description_not_blank CHECK (length(trim(description)) > 0);
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'gateway_payment_methods_last4_format') THEN
    ALTER TABLE gateway_payment_methods ADD CONSTRAINT gateway_payment_methods_last4_format CHECK (last4 ~ '^[0-9]{4}$');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'gateway_payment_methods_brand_allowed') THEN
    ALTER TABLE gateway_payment_methods ADD CONSTRAINT gateway_payment_methods_brand_allowed CHECK (brand IN ('visa', 'mastercard', 'amex', 'unknown'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'gateway_payment_methods_behavior_allowed') THEN
    ALTER TABLE gateway_payment_methods ADD CONSTRAINT gateway_payment_methods_behavior_allowed CHECK (behavior IN ('success', 'always_fail', 'fail_after_first'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'gateway_payment_methods_successful_charges_non_negative') THEN
    ALTER TABLE gateway_payment_methods ADD CONSTRAINT gateway_payment_methods_successful_charges_non_negative CHECK (successful_charges >= 0);
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'gateway_payment_methods' AND column_name = 'exp_month'
  ) THEN
    ALTER TABLE gateway_payment_methods ADD COLUMN exp_month INTEGER NOT NULL DEFAULT 12;
    ALTER TABLE gateway_payment_methods ADD COLUMN exp_year INTEGER NOT NULL DEFAULT 2030;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'gateway_payment_methods_exp_month_range') THEN
    ALTER TABLE gateway_payment_methods ADD CONSTRAINT gateway_payment_methods_exp_month_range CHECK (exp_month BETWEEN 1 AND 12);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'gateway_payment_methods_exp_year_range') THEN
    ALTER TABLE gateway_payment_methods ADD CONSTRAINT gateway_payment_methods_exp_year_range CHECK (exp_year BETWEEN 2000 AND 2100);
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'gateway_charges_amount_non_negative') THEN
    ALTER TABLE gateway_charges ADD CONSTRAINT gateway_charges_amount_non_negative CHECK (amount_cents >= 0);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'gateway_charges_payment_method_token_fkey') THEN
    ALTER TABLE gateway_charges
      ADD CONSTRAINT gateway_charges_payment_method_token_fkey
      FOREIGN KEY (payment_method_token) REFERENCES gateway_payment_methods(token);
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'api_idempotency_status_range') THEN
    ALTER TABLE api_idempotency ADD CONSTRAINT api_idempotency_status_range CHECK (response_status BETWEEN 100 AND 599);
  END IF;
END $$;
