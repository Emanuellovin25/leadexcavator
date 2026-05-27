# Referral Tracking System — Setup Guide

Everything is already wired up in the extension. You only need to complete the 5 steps below to go live.

---

## Step 1 — Create a Supabase project

1. Go to [supabase.com](https://supabase.com) and create a free account
2. Click **New Project**, pick a name (e.g. `lead-excavator`), choose a region close to your users
3. Wait ~2 minutes for the project to spin up

---

## Step 2 — Run the database schema

1. In your Supabase dashboard, go to **SQL Editor → New Query**
2. Paste the contents of **`supabase/schema.sql`** and click **Run**
3. You should see `referral_users` and `referral_events` tables appear in the Table Editor

---

## Step 3 — Deploy the Edge Functions

Install the Supabase CLI if you haven't: `npm install -g supabase`

```bash
# Log in
supabase login

# Link to your project (get the project ref from Dashboard → Settings → General)
supabase link --project-ref YOUR_PROJECT_REF

# Set required secrets
supabase secrets set STRIPE_SECRET_KEY=sk_live_...
supabase secrets set STRIPE_WEBHOOK_SECRET=whsec_...   # set after step 4

# Deploy both functions
supabase functions deploy referral
supabase functions deploy stripe-webhook
```

Your functions will be live at:
- `https://YOUR_PROJECT.supabase.co/functions/v1/referral`
- `https://YOUR_PROJECT.supabase.co/functions/v1/stripe-webhook`

---

## Step 4 — Configure the Stripe webhook

1. In the [Stripe Dashboard](https://dashboard.stripe.com) → **Developers → Webhooks → Add endpoint**
2. **Endpoint URL:** `https://YOUR_PROJECT.supabase.co/functions/v1/stripe-webhook`
3. **Events to listen for** (select all 3):
   - `checkout.session.completed`
   - `customer.subscription.created`
   - `invoice.payment_succeeded`
4. Copy the **Signing secret** (`whsec_...`)
5. Run: `supabase secrets set STRIPE_WEBHOOK_SECRET=whsec_YOUR_SECRET`

### Connect Stripe customer emails to referral users
For the webhook to attribute payments correctly, ensure your Stripe checkout passes the customer's email. In your payment flow:
```js
// When creating a Stripe checkout session, include the customer email:
const session = await stripe.checkout.sessions.create({
  customer_email: userEmail,   // ← must match the email stored in the extension
  // ... rest of your session config
});
```

---

## Step 5 — Configure the extension

Open **`utils/referral.js`** and replace the two placeholder values at the top:

```js
const REFERRAL_SUPABASE_URL = 'https://YOUR_PROJECT.supabase.co';  // ← paste your project URL
const REFERRAL_ANON_KEY     = 'eyJ...';                             // ← paste your anon key
```

**Where to find these values:**
Supabase Dashboard → **Project Settings → API**
- Project URL → `REFERRAL_SUPABASE_URL`
- `anon` / `public` key → `REFERRAL_ANON_KEY`

> The anon key is safe to include in the extension — it only allows calling Edge Functions.
> All database access goes through the server-side service role key (never exposed to users).

---

## Step 6 — Add the website snippet (enables install attribution)

Add this 3-line snippet to your `leadexcavator.com` website's `<head>` (or before `</body>`).
It stores the referral code in localStorage when someone visits via a referral link,
so the extension can read it right after install:

```html
<script>
  (function(){
    var ref = new URLSearchParams(location.search).get('ref');
    if (ref && /^[a-z0-9]{6,12}$/.test(ref)) {
      try { localStorage.setItem('le_pending_referral', ref); } catch(_){}
    }
  })();
</script>
```

---

## How the full flow works

```
User A opens popup → registers → gets referral_code "abc12345"
Referral link: https://leadexcavator.com/?ref=abc12345

User B visits link → website stores "abc12345" in localStorage
User B clicks "Add to Chrome" → installs extension
background.js reads "abc12345" from the website tab's localStorage
Stores: le_referred_by = "abc12345", le_referred_by_pending = true

User B opens popup for the first time
popup.js calls Referral.getStats() → which calls register()
register() sends { installId, referredBy: "abc12345" } to Supabase
Supabase records the referral event

User A's stats now show: Installs: 1

User B subscribes via Stripe
Stripe fires checkout.session.completed with customer email
stripe-webhook finds User B in referral_users by email
stripe-webhook calls grantReward("abc12345", User B's installId)
User A gets 14 free days of Unlimited → bonus_expires_at set in DB

Next time User A opens popup:
getStats() returns { plan: "unlimited", bonusExpiresAt: "...", stats: { freeDays: 14 } }
popup syncs le_plan = "unlimited" in local storage → full Unlimited access
Stats strip shows: Free Days: 14 ✨
```

---

## Abuse prevention built in

| Threat | Protection |
|--------|-----------|
| Same person referring themselves | `install_id` check in `handleTrackInstall` — referrer can't equal referred |
| Double-rewarding a single referral | `reward_granted` boolean + DB UNIQUE constraint on `(referrer_code, referred_install_id)` |
| Overwriting attribution with a new referrer | `referred_by` is set **once** (first-touch) and never updated |
| Bonus expiry bypass | `checkPlan` and `getStats` both expire `unlimited` → `free` when `bonus_expires_at` has passed |
| Paying subscribers downgraded | `unlimited_paid` plan is never touched by the bonus expiry logic |

---

## Admin view

Run this in Supabase SQL Editor to see all referral activity:

```sql
SELECT * FROM referral_stats_summary ORDER BY total_paid DESC;
```

---

## Troubleshooting

**Stats show dashes `—`**
→ `REFERRAL_SUPABASE_URL` or `REFERRAL_ANON_KEY` not set in `utils/referral.js`

**Webhook not firing**
→ Confirm the endpoint URL in Stripe dashboard matches your Supabase function URL exactly

**Referral not attributed after install**
→ The user must have `leadexcavator.com?ref=CODE` open in a tab when they click "Add to Chrome"
→ Or the website snippet must be installed so it stores the code before the tab is closed

**Bonus not showing in popup**  
→ Reopen the popup (stats cache TTL is 1 min); or call `chrome.storage.local.remove('le_ref_stats_cache')` in DevTools
