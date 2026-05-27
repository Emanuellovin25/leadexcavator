-- ═══════════════════════════════════════════════════════════
-- LEAD EXCAVATOR — Referral Tracking System
-- Supabase / PostgreSQL Schema
-- Run this in: Supabase Dashboard → SQL Editor → New query
-- ═══════════════════════════════════════════════════════════

-- Enable UUID generation
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ─────────────────────────────────────────────────────────
-- TABLE: referral_users
-- One row per extension install. Tracks plan, referral code,
-- who referred them, and any bonus days granted.
-- ─────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS referral_users (
  id                UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  install_id        TEXT        UNIQUE NOT NULL,       -- UUID stored in extension chrome.storage
  email             TEXT,                              -- Google email (optional, from OAuth)
  referral_code     CHAR(8)     UNIQUE NOT NULL,       -- 8-char code shared in links
  referred_by       TEXT,                              -- referral_code of who invited them
  plan              TEXT        NOT NULL DEFAULT 'free',
    -- 'free'           = no subscription
    -- 'unlimited'      = active bonus from referral reward
    -- 'unlimited_paid' = active paying subscriber (immune to downgrade)
  bonus_expires_at  TIMESTAMPTZ,                       -- when referral bonus expires (null = not set)
  stripe_customer_id    TEXT,                             -- matched from Stripe webhook
  subscription_id       TEXT,                             -- Stripe subscription ID (sub_...)
  subscription_status   TEXT,                             -- 'active' | 'past_due' | 'canceled' | 'trialing' | etc.
  subscription_ends_at  TIMESTAMPTZ,                      -- current period end (grace window on cancellation)
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ─────────────────────────────────────────────────────────
-- TABLE: referral_events
-- One row per (referrer, referred) pair.
-- event_type tracks the deepest funnel stage reached:
--   'install' → someone installed via the link
--   'paid'    → that person became a paying customer
-- reward_granted = true once we've added 14 days to referrer
-- ─────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS referral_events (
  id                   UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  referrer_code        TEXT        NOT NULL,       -- the referrer's referral_code
  referred_install_id  TEXT        NOT NULL,       -- the referred user's install_id
  event_type           TEXT        NOT NULL DEFAULT 'install',
    -- 'install' | 'paid'
  reward_granted       BOOLEAN     NOT NULL DEFAULT false,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
  converted_at         TIMESTAMPTZ,                -- when event_type was upgraded to 'paid'

  -- One referral pair per referrer ↔ referred person (no duplicates)
  CONSTRAINT uq_referral_pair UNIQUE (referrer_code, referred_install_id)
);

-- ─────────────────────────────────────────────────────────
-- INDEXES for query performance
-- ─────────────────────────────────────────────────────────
CREATE INDEX IF NOT EXISTS idx_ref_users_install_id
  ON referral_users (install_id);

CREATE INDEX IF NOT EXISTS idx_ref_users_referral_code
  ON referral_users (referral_code);

CREATE INDEX IF NOT EXISTS idx_ref_users_email
  ON referral_users (email)
  WHERE email IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_ref_users_stripe
  ON referral_users (stripe_customer_id)
  WHERE stripe_customer_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_ref_users_subscription
  ON referral_users (subscription_id)
  WHERE subscription_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_ref_events_referrer
  ON referral_events (referrer_code);

CREATE INDEX IF NOT EXISTS idx_ref_events_referred
  ON referral_events (referred_install_id);

-- ─────────────────────────────────────────────────────────
-- UPDATED_AT trigger (auto-refresh on row update)
-- ─────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_ref_users_updated_at ON referral_users;
CREATE TRIGGER trg_ref_users_updated_at
  BEFORE UPDATE ON referral_users
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- ─────────────────────────────────────────────────────────
-- ROW LEVEL SECURITY
-- Edge Functions use service_role key → bypass RLS entirely.
-- Anon key (used in extension) should NOT directly access tables.
-- All table access goes through Edge Functions only.
-- ─────────────────────────────────────────────────────────
ALTER TABLE referral_users  ENABLE ROW LEVEL SECURITY;
ALTER TABLE referral_events ENABLE ROW LEVEL SECURITY;

-- Deny all direct access via anon/authenticated keys.
-- Edge Functions (service_role) bypass RLS automatically.
-- No policies needed — Edge Functions are the only path in.

-- ─────────────────────────────────────────────────────────
-- MIGRATION: Add subscription columns (safe to run on existing DB)
-- ─────────────────────────────────────────────────────────
ALTER TABLE referral_users
  ADD COLUMN IF NOT EXISTS subscription_id      TEXT,
  ADD COLUMN IF NOT EXISTS subscription_status  TEXT,
  ADD COLUMN IF NOT EXISTS subscription_ends_at TIMESTAMPTZ;

-- ─── Email verification usage tracking ───────────────────
ALTER TABLE referral_users
  ADD COLUMN IF NOT EXISTS email_verif_count INT     DEFAULT 0,
  ADD COLUMN IF NOT EXISTS email_verif_month TEXT;   -- 'YYYY-MM' of current month

CREATE INDEX IF NOT EXISTS idx_ref_users_subscription
  ON referral_users (subscription_id)
  WHERE subscription_id IS NOT NULL;

-- ─────────────────────────────────────────────────────────
-- HELPER VIEW: referral_stats_summary (useful for admin)
-- ─────────────────────────────────────────────────────────
CREATE OR REPLACE VIEW referral_stats_summary AS
SELECT
  ru.referral_code,
  ru.email,
  ru.install_id,
  ru.plan,
  ru.bonus_expires_at,
  COUNT(re.id)                                          AS total_referrals,
  COUNT(re.id) FILTER (WHERE re.event_type = 'install') AS total_installs,
  COUNT(re.id) FILTER (WHERE re.event_type = 'paid')    AS total_paid,
  COUNT(re.id) FILTER (WHERE re.reward_granted = true)  AS rewards_granted,
  COUNT(re.id) FILTER (WHERE re.reward_granted = true) * 14 AS free_days_earned,
  ru.created_at
FROM referral_users ru
LEFT JOIN referral_events re ON re.referrer_code = ru.referral_code
GROUP BY ru.id
ORDER BY total_paid DESC, total_installs DESC;

-- ═══════════════════════════════════════════════════════════
-- MIGRATION: ZeroBounce Integration
-- Rulează în: Supabase Dashboard → SQL Editor → New query
-- ═══════════════════════════════════════════════════════════

-- ─── 1. Coloana pentru credite topup cumpărate ───────────
ALTER TABLE referral_users
  ADD COLUMN IF NOT EXISTS zb_topup_credits INT NOT NULL DEFAULT 0;

-- ─── 2. Tabel log verificări (pentru export CSV) ─────────
CREATE TABLE IF NOT EXISTS email_verifications (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  install_id  TEXT        NOT NULL,
  email       TEXT        NOT NULL,
  status      TEXT        NOT NULL,   -- 'valid' | 'invalid' | 'bounce' | 'unknown'
  sub_status  TEXT,                   -- sub_status raw din ZeroBounce (export: reason)
  source      TEXT        NOT NULL DEFAULT 'zerobounce',
  verified_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  source_url  TEXT,                   -- opțional: URL-ul lead-ului la momentul verificării
  business_name TEXT                  -- opțional: numele business-ului la momentul verificării
);

-- Coloane noi pentru legătura verificare ↔ lead (migration safe)
ALTER TABLE email_verifications ADD COLUMN IF NOT EXISTS source_url    TEXT;
ALTER TABLE email_verifications ADD COLUMN IF NOT EXISTS business_name TEXT;

CREATE INDEX IF NOT EXISTS idx_ev_install_id  ON email_verifications (install_id);
CREATE INDEX IF NOT EXISTS idx_ev_email       ON email_verifications (email);
CREATE INDEX IF NOT EXISTS idx_ev_verified_at ON email_verifications (verified_at DESC);
CREATE INDEX IF NOT EXISTS idx_ev_status      ON email_verifications (status);

-- RLS: acces doar prin Edge Functions (service_role)
ALTER TABLE email_verifications ENABLE ROW LEVEL SECURITY;

-- ─── 3. Funcție RPC pentru increment atomic topup credits ─
-- Folosită de stripe-webhook pentru a evita race conditions.
CREATE OR REPLACE FUNCTION increment_topup_credits(
  p_install_id TEXT,
  p_amount     INT
) RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  UPDATE referral_users
     SET zb_topup_credits = COALESCE(zb_topup_credits, 0) + p_amount
   WHERE install_id = p_install_id;
END;
$$;

-- ─── Early adopter / paid customer tracking ──────────────
ALTER TABLE referral_users
  ADD COLUMN IF NOT EXISTS is_paid_customer BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS billing_tier     TEXT,
  ADD COLUMN IF NOT EXISTS lifetime_access  BOOLEAN NOT NULL DEFAULT false;

-- Backfill: existing paying subscribers count toward the 250 cap
UPDATE referral_users
   SET is_paid_customer = true
 WHERE plan = 'unlimited_paid'
   AND is_paid_customer = false;

CREATE INDEX IF NOT EXISTS idx_ref_users_paid_customer
  ON referral_users (is_paid_customer)
  WHERE is_paid_customer = true;

/** Count users who completed at least one payment (founder or PRO). */
CREATE OR REPLACE FUNCTION count_paid_customers()
RETURNS INT
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
  SELECT COUNT(*)::INT FROM referral_users WHERE is_paid_customer = true;
$$;
