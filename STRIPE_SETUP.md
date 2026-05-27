# Stripe Setup — Lead Excavator PRO Plan

Complete these steps once. After setup the Upgrade button will be fully live for **monthly ($19.99/mo)** and **annual ($149/yr)** checkout.

---

## Step 1 — Create PRO Prices in Stripe

### Monthly — $19.99/mo

1. Go to **Stripe Dashboard → Products → Add product**
2. Name: `Lead Excavator PRO`
3. Pricing model: **Recurring · Monthly**
4. Price: **$19.99 USD**
5. Click **Save product**
6. Copy the **Price ID** — looks like `price_1ABC...`

### Annual — $149/yr

1. On the same product, click **Add another price**
2. Pricing model: **Recurring · Yearly**
3. Price: **$149 USD**
4. Save and copy the **annual Price ID**

Annual savings vs 12× monthly: $19.99 × 12 = $239.88 → **$90.88 saved (~38% off)**.

---

## Step 2 — Set Supabase Secrets

Run these in your terminal (requires Supabase CLI):

```bash
supabase secrets set STRIPE_SECRET_KEY=sk_live_...
supabase secrets set STRIPE_WEBHOOK_SECRET=whsec_...
supabase secrets set STRIPE_PRICE_ID=price_...              # $19.99/mo PRO
supabase secrets set STRIPE_PRICE_ID_YEARLY=price_...       # $149/yr PRO
supabase secrets set STRIPE_SUCCESS_URL=https://leadexcavator.com/success
supabase secrets set STRIPE_CANCEL_URL=https://leadexcavator.com/upgrade
```

> For testing, use `sk_test_...` and the test webhook secret.

---

## Step 3 — Deploy Edge Functions

```bash
supabase functions deploy create-checkout
supabase functions deploy stripe-webhook
supabase functions deploy referral
```

---

## Step 4 — Run the Schema Migration

In **Supabase Dashboard → SQL Editor**, run the full `supabase/schema.sql`.

The migration block at the bottom safely adds new columns to an existing `referral_users` table:
```sql
ALTER TABLE referral_users
  ADD COLUMN IF NOT EXISTS subscription_id      TEXT,
  ADD COLUMN IF NOT EXISTS subscription_status  TEXT,
  ADD COLUMN IF NOT EXISTS subscription_ends_at TIMESTAMPTZ;
```

---

## Step 5 — Configure the Stripe Webhook

1. **Stripe Dashboard → Developers → Webhooks → Add endpoint**
2. **Endpoint URL:**
   ```
   https://<your-project-ref>.supabase.co/functions/v1/stripe-webhook
   ```
3. **Events to listen for** (select all of these):
   - `checkout.session.completed`
   - `customer.subscription.created`
   - `customer.subscription.updated`
   - `customer.subscription.deleted`
   - `invoice.payment_succeeded`
   - `invoice.payment_failed`
4. Click **Add endpoint**
5. Copy the **Signing secret** (`whsec_...`) → paste into Step 2 above

---

## Step 6 — Configure the Extension

Supabase credentials live in `utils/config.js` (`SUPABASE_URL`, `SUPABASE_ANON_KEY`).

Pricing constants (`PRO_MONTHLY_PRICE`, `PRO_YEARLY_PRICE`, savings helpers) are also in `utils/config.js`.

---

## How the Full Flow Works

```
User picks Monthly or Annual in Settings
  → settings.js calls Referral.createCheckout({ billingInterval })
  → create-checkout Edge Function picks STRIPE_PRICE_ID or STRIPE_PRICE_ID_YEARLY
  → Extension opens Stripe-hosted Checkout page in new tab
  → User completes payment
  → Stripe fires webhook → stripe-webhook Edge Function
  → User's plan set to 'unlimited_paid' in DB
  → Next popup open: checkPlan() returns 'unlimited_paid'
  → CSV limits removed, PRO features unlocked
  → If user was referred → referrer gets 14 free days
```

Side-panel limit prompts still open checkout with **monthly** by default; full monthly/annual choice is in Settings.

---

## Subscription Lifecycle

| Stripe Event | What happens |
|---|---|
| `checkout.session.completed` | Plan → `unlimited_paid`, features unlocked |
| `invoice.payment_succeeded` (renewal) | Plan stays `unlimited_paid`, period extended |
| `invoice.payment_failed` | Marked `past_due` — access kept during Stripe retry window |
| `customer.subscription.updated` (canceled/unpaid) | Plan → `free`, features locked |
| `customer.subscription.deleted` | Plan → `free` immediately |
| `customer.subscription.updated` (reactivated) | Plan → `unlimited_paid` restored |

---

## Testing with Stripe CLI

```bash
# Forward events to your local Supabase
stripe listen --forward-to https://<project>.supabase.co/functions/v1/stripe-webhook

# Trigger a test payment
stripe trigger checkout.session.completed

# Trigger a failed payment
stripe trigger invoice.payment_failed

# Trigger a cancellation
stripe trigger customer.subscription.deleted
```

Use test card `4242 4242 4242 4242` (any future expiry, any CVC) in test mode.

To test annual checkout from the extension: Settings → pick **Annual** → Upgrade to PRO.
