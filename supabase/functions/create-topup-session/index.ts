// ═══════════════════════════════════════════════════════════
// LEAD EXCAVATOR — Supabase Edge Function: /create-topup-session
//
// Creează o sesiune Stripe Checkout pentru top-up de credite
// ZeroBounce (+500 credite, plată unică $5.99).
//
// Flow:
//   1. Extension trimite { installId, email? }
//   2. Găsim/creăm Stripe Customer
//   3. Creăm Checkout Session (mode: 'payment', one-time)
//   4. metadata: { topup: 'true', installId, credits: '500' }
//   5. stripe-webhook detectează topup și adaugă creditele
//
// Required Supabase secrets:
//   STRIPE_SECRET_KEY        — sk_live_... sau sk_test_...
//   STRIPE_PRICE_ID_TOPUP    — price_... (produs one-time $5.99)
//   STRIPE_SUCCESS_URL       — ex: https://leadexcavator.com/dashboard?topup=success
//   STRIPE_CANCEL_URL        — ex: https://leadexcavator.com/dashboard?topup=cancel
//
// Deploy: supabase functions deploy create-topup-session
// ═══════════════════════════════════════════════════════════

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import Stripe from 'https://esm.sh/stripe@14.21.0?target=deno'

const stripe = new Stripe(Deno.env.get('STRIPE_SECRET_KEY')!, {
  apiVersion: '2023-10-16',
  httpClient: Stripe.createFetchHttpClient(),
})

const supabase = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
)

const CORS = {
  'Access-Control-Allow-Origin':  '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const TOPUP_CREDITS = 500   // credite acordate per top-up

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json' },
  })
}

serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS })
  if (req.method !== 'POST')   return json({ error: 'Method not allowed' }, 405)

  let body: Record<string, unknown>
  try { body = await req.json() }
  catch { return json({ error: 'Invalid JSON body' }, 400) }

  const installId = (body.installId as string | undefined)?.trim()
  const email     = (body.email     as string | undefined)?.toLowerCase().trim() || undefined

  if (!installId) return json({ error: 'installId is required' }, 400)

  // ── 1. Look up user ───────────────────────────────────
  const { data: user, error: dbErr } = await supabase
    .from('referral_users')
    .select('stripe_customer_id, plan')
    .eq('install_id', installId)
    .maybeSingle()

  if (dbErr) {
    console.error('[create-topup-session] DB error:', dbErr.message)
    return json({ error: 'Database error' }, 500)
  }
  if (!user) return json({ error: 'User not found' }, 404)

  // ── 2. Rezolvăm Stripe Customer ───────────────────────
  let customerId: string | null = user.stripe_customer_id || null

  if (!customerId && email) {
    try {
      const existing = await stripe.customers.list({ email, limit: 1 })
      if (existing.data.length > 0) customerId = existing.data[0].id
    } catch (e) {
      console.warn('[create-topup-session] Customer search failed:', (e as Error).message)
    }
  }

  if (!customerId) {
    try {
      const customer = await stripe.customers.create({
        email,
        metadata: { installId },
      })
      customerId = customer.id
    } catch (e) {
      console.error('[create-topup-session] Customer creation failed:', (e as Error).message)
      return json({ error: 'Failed to create customer' }, 500)
    }
  }

  // Salvăm customerId dacă e nou
  if (!user.stripe_customer_id) {
    await supabase
      .from('referral_users')
      .update({ stripe_customer_id: customerId })
      .eq('install_id', installId)
  }

  // ── 3. Checkout Session (one-time payment) ────────────
  const priceId    = Deno.env.get('STRIPE_PRICE_ID_TOPUP')
  const successUrl = Deno.env.get('STRIPE_SUCCESS_URL') || 'https://leadexcavator.com/dashboard?topup=success'
  const cancelUrl  = Deno.env.get('STRIPE_CANCEL_URL')  || 'https://leadexcavator.com/dashboard?topup=cancel'

  if (!priceId) {
    console.error('[create-topup-session] STRIPE_PRICE_ID_TOPUP not set')
    return json({ error: 'Top-up not configured — contact support' }, 500)
  }

  let session: Stripe.Checkout.Session
  try {
    session = await stripe.checkout.sessions.create({
      customer:    customerId,
      mode:        'payment',             // ← one-time, nu subscription
      line_items:  [{ price: priceId, quantity: 1 }],
      success_url: `${successUrl}?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url:  cancelUrl,
      // Metadata cheie pentru webhook — identifică că e topup, nu subscripție
      metadata: {
        topup:      'true',
        installId,
        credits:    String(TOPUP_CREDITS),
      },
      allow_promotion_codes:      true,
      billing_address_collection: 'auto',
    })
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e)
    console.error('[create-topup-session] Session creation failed:', msg)
    return json({ error: 'Failed to create checkout session' }, 500)
  }

  console.log(`[create-topup-session] ✓ Session created for installId=${installId} (${TOPUP_CREDITS} credits)`)
  return json({ url: session.url })
})
