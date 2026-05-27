-- ═══════════════════════════════════════════════════════════
-- LEAD EXCAVATOR — Admin System Schema
-- Run this in: Supabase Dashboard → SQL Editor → New query
-- ═══════════════════════════════════════════════════════════

-- ─────────────────────────────────────────────────────────
-- STEP 1: Add admin override columns to referral_users
-- ─────────────────────────────────────────────────────────
ALTER TABLE referral_users
  ADD COLUMN IF NOT EXISTS override_type        TEXT,        -- 'manual_grant' | 'referral_reward' | 'custom_plan' | 'permanent'
  ADD COLUMN IF NOT EXISTS override_expires_at  TIMESTAMPTZ, -- when this admin override expires (NULL = permanent)
  ADD COLUMN IF NOT EXISTS custom_plan_label    TEXT,        -- e.g. 'Influencer Deal', 'Beta Tester', 'Partner'
  ADD COLUMN IF NOT EXISTS custom_price         TEXT,        -- display only, e.g. '$4.99/mo'
  ADD COLUMN IF NOT EXISTS admin_note           TEXT,        -- last admin action reason/note
  ADD COLUMN IF NOT EXISTS admin_granted_by     TEXT,        -- email of admin who last acted
  ADD COLUMN IF NOT EXISTS admin_granted_at     TIMESTAMPTZ; -- timestamp of last admin action

-- ─────────────────────────────────────────────────────────
-- STEP 2: admin_audit_log
-- Full history of every admin action taken on any user.
-- ─────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS admin_audit_log (
  id              UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  target_email    TEXT        NOT NULL,          -- user email acted upon
  target_user_id  UUID,                          -- referral_users.id (if found)
  action          TEXT        NOT NULL,
    -- 'grant_access'       — gave unlimited access
    -- 'revoke_access'      — removed unlimited access
    -- 'extend_subscription'— pushed out expiry date
    -- 'add_referral_days'  — added bonus days
    -- 'set_custom_plan'    — assigned custom plan label/price
    -- 'grant_permanent'    — granted permanent access
    -- 'cms_update'         — updated CMS content key
  previous_state  JSONB,                         -- snapshot of relevant fields before change
  new_state       JSONB,                         -- snapshot of relevant fields after change
  expires_at      TIMESTAMPTZ,                   -- what expiry was set (if applicable)
  reason          TEXT,                          -- admin-entered note/reason
  admin_email     TEXT        NOT NULL,          -- who performed the action
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_audit_target_email ON admin_audit_log (target_email);
CREATE INDEX IF NOT EXISTS idx_audit_admin_email  ON admin_audit_log (admin_email);
CREATE INDEX IF NOT EXISTS idx_audit_action       ON admin_audit_log (action);
CREATE INDEX IF NOT EXISTS idx_audit_created_at   ON admin_audit_log (created_at DESC);

-- RLS: deny all direct access — admin dashboard uses service_role key
ALTER TABLE admin_audit_log ENABLE ROW LEVEL SECURITY;

-- ─────────────────────────────────────────────────────────
-- STEP 3: cms_content
-- Key-value store for all editable UI text in the extension.
-- Admin edits via dashboard → extension fetches on load.
-- ─────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS cms_content (
  key           TEXT        PRIMARY KEY,         -- unique identifier, e.g. 'pricing.monthly_price'
  value         TEXT        NOT NULL,            -- the actual display text
  label         TEXT        NOT NULL,            -- human-readable name shown in admin
  category      TEXT        NOT NULL DEFAULT 'general',
    -- 'pricing' | 'referral' | 'onboarding' | 'banners' | 'features' | 'general'
  description   TEXT,                            -- optional hint for admin editors
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by    TEXT                             -- last admin email to change this
);

-- RLS: allow anon reads (extension fetches without auth) — admin writes via service_role
ALTER TABLE cms_content ENABLE ROW LEVEL SECURITY;

-- Policy: extension can read CMS content (public, cached)
CREATE POLICY "cms_public_read"
  ON cms_content FOR SELECT
  USING (true);

-- ─────────────────────────────────────────────────────────
-- STEP 4: Seed default CMS content
-- These are the defaults — admin can edit any of them.
-- ─────────────────────────────────────────────────────────
INSERT INTO cms_content (key, value, label, category, description) VALUES

-- Pricing
('pricing.monthly_price',       '$9.99/mo',           'Monthly Price',            'pricing',    'Shown on upgrade buttons and pricing screens'),
('pricing.headline',            'Unlock Unlimited Leads', 'Pricing Headline',      'pricing',    'Main headline on the upgrade/pricing screen'),
('pricing.subheadline',         'Extract unlimited contacts, export to CSV, verify emails, and access 90 days of history.', 'Pricing Subheadline', 'pricing', 'Supporting text below the pricing headline'),
('pricing.cta_button',         'Upgrade to Unlimited',   'Upgrade CTA Button',    'pricing',    'Text on the primary upgrade button'),
('pricing.free_plan_label',    'Free',                   'Free Plan Label',        'pricing',    'Label shown for free plan users'),
('pricing.paid_plan_label',    'Unlimited',              'Paid Plan Label',        'pricing',    'Label shown for paid plan users'),
('pricing.per_referral_reward', '14 free days',          'Per-Referral Reward',   'pricing',    'Reward text shown in referral section'),

-- Referral
('referral.headline',           'Refer friends, earn free days', 'Referral Headline', 'referral', 'Main referral section headline'),
('referral.subheadline',        'For every friend who upgrades, you get 14 extra days of Unlimited — free.', 'Referral Subheadline', 'referral', 'Supporting text in referral section'),
('referral.share_button',       'Share your link',       'Share Button Text',     'referral',   'Text on the referral share button'),
('referral.reward_earned',      '🎁 You earned {days} free days!', 'Reward Earned Message', 'referral', 'Shown when a referral reward is credited. Use {days} placeholder.'),
('referral.link_copied',        'Link copied!',          'Link Copied Toast',     'referral',   'Toast message when referral link is copied'),
('referral.invite_message',     'Try Lead Excavator — extract leads from Google Maps instantly. Use my link: {url}', 'Default Invite Message', 'referral', 'Pre-filled share text. Use {url} placeholder for the referral link.'),

-- Onboarding
('onboarding.welcome_title',    'Welcome to Lead Excavator', 'Welcome Title',     'onboarding', 'First thing new users see'),
('onboarding.welcome_subtitle', 'Extract leads from Google Maps in seconds.', 'Welcome Subtitle', 'onboarding', 'Subtitle below welcome title'),
('onboarding.email_prompt',     'Enter your email to sync your plan across devices', 'Email Prompt', 'onboarding', 'Prompt shown asking user for their email'),
('onboarding.free_limit_notice','You can extract up to 10 leads per month on the Free plan.', 'Free Limit Notice', 'onboarding', 'Shown to new free users explaining limits'),

-- Banners / Upgrade prompts
('banner.limit_reached',        'Monthly limit reached. Upgrade to Unlimited for endless leads.', 'Limit Reached Banner', 'banners', 'Shown when free user hits extraction limit'),
('banner.upgrade_prompt',       'You''re on the Free plan. Upgrade for unlimited extractions, CSV export, and email verification.', 'Upgrade Prompt Banner', 'banners', 'Generic upgrade nudge shown throughout the UI'),
('banner.trial_expiring',       'Your free access expires in {days} days. Upgrade to keep going.', 'Trial Expiring Banner', 'banners', 'Shown when referral bonus is close to expiring. Use {days} placeholder.'),
('banner.csv_limit',            'CSV upload limit reached. Upgrade to upload unlimited files.', 'CSV Limit Banner', 'banners', 'Shown when free user hits CSV upload limit'),

-- Feature descriptions
('features.extraction',        'Extract emails, phones, websites, addresses, ratings, and more from any Google Maps search.', 'Extraction Feature Desc', 'features', 'Description of the core extraction feature'),
('features.csv_export',        'Export all your leads to CSV with one click. Compatible with Excel, Google Sheets, and any CRM.', 'CSV Export Feature Desc', 'features', 'Description of CSV export feature'),
('features.email_verify',      'Verify email addresses instantly — know which contacts are real before you reach out.', 'Email Verification Desc', 'features', 'Description of email verification feature'),
('features.history',           'Access up to 90 days of extraction history and re-download any past export.', 'History Feature Desc', 'features', 'Description of history feature'),

-- General
('general.app_name',           'Lead Excavator',         'App Name',             'general',    'The product name shown throughout the app'),
('general.support_email',      'support@leadexcavator.com', 'Support Email',     'general',    'Support contact email shown to users'),
('general.website_url',        'https://leadexcavator.com', 'Website URL',       'general',    'Main website URL')

ON CONFLICT (key) DO NOTHING;

-- ─────────────────────────────────────────────────────────
-- STEP 5: Auto-update updated_at on cms_content
-- ─────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION cms_update_timestamp()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_cms_updated_at ON cms_content;
CREATE TRIGGER trg_cms_updated_at
  BEFORE UPDATE ON cms_content
  FOR EACH ROW EXECUTE FUNCTION cms_update_timestamp();

-- ─────────────────────────────────────────────────────────
-- DONE — Run admin/index.html in a browser to use the dashboard.
-- The dashboard requires your Supabase SERVICE ROLE key
-- (Settings → API → service_role). Never expose this key publicly.
-- ─────────────────────────────────────────────────────────
