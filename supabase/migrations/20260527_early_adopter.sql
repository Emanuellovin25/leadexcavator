-- Early adopter: paid customer tracking + founder cap counter
ALTER TABLE referral_users
  ADD COLUMN IF NOT EXISTS is_paid_customer BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS billing_tier     TEXT,
  ADD COLUMN IF NOT EXISTS lifetime_access  BOOLEAN NOT NULL DEFAULT false;

UPDATE referral_users
   SET is_paid_customer = true
 WHERE plan = 'unlimited_paid'
   AND is_paid_customer = false;

CREATE INDEX IF NOT EXISTS idx_ref_users_paid_customer
  ON referral_users (is_paid_customer)
  WHERE is_paid_customer = true;

CREATE OR REPLACE FUNCTION count_paid_customers()
RETURNS INT
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
  SELECT COUNT(*)::INT FROM referral_users WHERE is_paid_customer = true;
$$;
