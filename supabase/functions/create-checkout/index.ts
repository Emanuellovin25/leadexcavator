// ═══════════════════════════════════════════════════════════
// LEAD EXCAVATOR — Supabase Edge Function: /create-checkout
//
// Creates a Stripe Checkout Session for the PRO (Unlimited) plan
// and returns the hosted checkout URL to the extension.
//
// Flow:
//   1. Extension sends { installId, email?, billingInterval? }
//   2. Function finds/creates a Stripe Customer
//   3. Function creates a Checkout Session (subscription mode)
//   4. Returns { url } → extension opens it in a new tab
//   5. After payment, Stripe calls /stripe-webhook
//
// Required Supabase Secrets:
//   STRIPE_SECRET_KEY        — sk_live_... (or sk_test_... for testing)
//   STRIPE_PRICE_ID          — price_... ($19.99/mo PRO recurring price)
//   STRIPE_PRICE_ID_YEARLY   — price_... ($149/yr PRO recurring price)
//   STRIPE_SUCCESS_URL       — e.g. https://leadexcavator.com/success
//   STRIPE_CANCEL_URL        — e.g. https://leadexcavator.com/upgrade
//
// Deploy: supabase functions deploy create-checkout
// ═══════════════════════════════════════════════════════════

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import Stripe from 'https://esm.sh/stripe@14.21.0?target=deno'

// ─── Clients ──────────────────────────────────────────────
const stripe = new Stripe(Deno.env.get('STRIPE_SECRET_KEY')!, {
  apiVersion: '2023-10-16',
  httpClient: Stripe.createFetchHttpClient(),
})

const supabase = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
)

// ─── CORS (Chrome extensions need this) ───────────────────
const CORS = {
  'Access-Control-Allow-Origin':  '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json' },
  })
}

// ─── Main Handler ─────────────────────────────────────────
serve(async (req: Request) => {
  // Preflight
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS })
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)

  let body: Record<string, unknown>
  try {
    body = await req.json()
  } catch {
    return json({ error: 'Invalid JSON body' }, 400)
  }

  const installId        = (body.installId as string | undefined)?.trim()
  const email            = (body.email as string | undefined)?.toLowerCase().trim() || undefined
  const billingInterval  = (body.billingInterval as string | undefined)?.trim() || 'monthly'

  if (!installId) return json({ error: 'installId is required' }, 400)
  if (billingInterval !== 'monthly' && billingInterval !== 'yearly') {
    return json({ error: 'billingInterval must be monthly or yearly' }, 400)
  }

  // ── 1. Look up existing user ───────────────────────────
  const { data: user, error: dbErr } = await supabase
    .from('referral_users')
    .select('stripe_customer_id, plan, subscription_id, subscription_status')
    .eq('install_id', installId)
    .maybeSingle()

  if (dbErr) {
    console.error('[create-checkout] DB error:', dbErr.message)
    return json({ error: 'Database error' }, 500)
  }

  // ── 2. Block if already an active paying subscriber ────
  if (
    user?.plan === 'unlimited_paid' &&
    user?.subscription_status === 'active'
  ) {
    return json({ error: 'already_subscribed' }, 400)
  }

  // ── 3. Resolve or create Stripe Customer ──────────────
  let customerId: string | null = user?.stripe_customer_id || null

  // If no customer ID yet, search by email first (avoids duplicates)
  if (!customerId && email) {
    try {
      const existing = await stripe.customers.list({ email, limit: 1 })
      if (existing.data.length > 0) {
        customerId = existing.data[0].id
        console.log('[create-checkout] Found existing Stripe customer:', customerId)
      }
    } catch (e) {
      console.warn('[create-checkout] Customer search failed:', (e as Error).message)
    }
  }

  // Create a new customer if still not found
  if (!customerId) {
    try {
      const customer = await stripe.customers.create({
        email:    email,
        metadata: { installId },
      })
      customerId = customer.id
      console.log('[create-checkout] Created new Stripe customer:', customerId)
    } catch (e) {
      console.error('[create-checkout] Customer creation failed:', (e as Error).message)
      return json({ error: 'Failed to create customer' }, 500)
    }
  }

  // Persist customer ID in DB (safe upsert — doesn't reset other fields)
  await supabase
    .from('referral_users')
    .update({ stripe_customer_id: customerId })
    .eq('install_id', installId)

  // ── 4. Create Stripe Checkout Session ─────────────────
  const monthlyPriceId = Deno.env.get('STRIPE_PRICE_ID')
  const yearlyPriceId  = Deno.env.get('STRIPE_PRICE_ID_YEARLY')
  const successUrl     = Deno.env.get('STRIPE_SUCCESS_URL') || 'https://leadexcavator.com/success'
  const cancelUrl      = Deno.env.get('STRIPE_CANCEL_URL')  || 'https://leadexcavator.com/upgrade'

  const priceId = billingInterval === 'yearly' ? yearlyPriceId : monthlyPriceId

  if (!priceId) {
    const missing = billingInterval === 'yearly' ? 'STRIPE_PRICE_ID_YEARLY' : 'STRIPE_PRICE_ID'
    console.error(`[create-checkout] ${missing} secret not set`)
    return json({ error: 'Payment not configured — contact support' }, 500)
  }

  let session: Stripe.Checkout.Session
  try {
    session = await stripe.checkout.sessions.create({
      customer: customerId,
      mode:     'subscription',

      line_items: [{
        price:    priceId,
        quantity: 1,
      }],

      // installId in metadata — webhook uses this to find the user
      metadata: { installId, billingInterval },
      subscription_data: {
        metadata: { installId, billingInterval },
      },

      success_url: `${successUrl}?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url:  cancelUrl,

      // Let users apply promo/coupon codes at checkout
      allow_promotion_codes:      true,
      billing_address_collection: 'auto',

      // customer is already set above via the Stripe customer object — no need for customer_email
    })
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e)
    console.error('[create-checkout] Session creation failed:', msg)
    return json({ error: 'Failed to create checkout session' }, 500)
  }

  console.log(`[create-checkout] ✓ Session created for installId=${installId} interval=${billingInterval}`)
  return json({ url: session.url })
})
