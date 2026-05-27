// ═══════════════════════════════════════════════════════════
// LEAD EXCAVATOR — Supabase Edge Function: /create-checkout
//
// Creates a Stripe Checkout Session for PRO or Founder (early adopter) plans.
//
// Flow:
//   1. Extension sends { installId, email?, planTier?, billingInterval? }
//   2. Function finds/creates a Stripe Customer
//   3. Founder tier (while spots remain): $9.99/mo or $97 lifetime
//   4. Standard tier: $19.99/mo or $149/yr PRO
//   5. Returns { url } → extension opens it in a new tab
//
// Required Supabase Secrets:
//   STRIPE_SECRET_KEY              — sk_live_... (or sk_test_...)
//   STRIPE_PRICE_ID                — $19.99/mo PRO
//   STRIPE_PRICE_ID_YEARLY         — $149/yr PRO
//   STRIPE_PRICE_ID_FOUNDER_MONTHLY — $9.99/mo founder (locked rate)
//   STRIPE_PRICE_ID_FOUNDER_LIFETIME — $97 one-time founder lifetime
//   STRIPE_SUCCESS_URL / STRIPE_CANCEL_URL
//
// Deploy: supabase functions deploy create-checkout
// ═══════════════════════════════════════════════════════════

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import Stripe from 'https://esm.sh/stripe@14.21.0?target=deno'
import { getEarlyAdopterStatus } from '../_shared/early-adopter.ts'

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

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json' },
  })
}

serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS })
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)

  let body: Record<string, unknown>
  try {
    body = await req.json()
  } catch {
    return json({ error: 'Invalid JSON body' }, 400)
  }

  const installId       = (body.installId as string | undefined)?.trim()
  const email           = (body.email as string | undefined)?.toLowerCase().trim() || undefined
  const planTierRaw     = (body.planTier as string | undefined)?.trim() || 'standard'
  const billingInterval = (body.billingInterval as string | undefined)?.trim() || 'monthly'

  if (!installId) return json({ error: 'installId is required' }, 400)

  const planTier = planTierRaw === 'founder' ? 'founder' : 'standard'

  if (!['monthly', 'yearly', 'lifetime'].includes(billingInterval)) {
    return json({ error: 'billingInterval must be monthly, yearly, or lifetime' }, 400)
  }

  if (billingInterval === 'lifetime' && planTier !== 'founder') {
    return json({ error: 'lifetime_requires_founder' }, 400)
  }

  if (planTier === 'founder' && billingInterval === 'yearly') {
    return json({ error: 'founder_yearly_not_available' }, 400)
  }

  const earlyAdopter = await getEarlyAdopterStatus(supabase)
  const useFounder = planTier === 'founder' && earlyAdopter.available

  if (planTier === 'founder' && !earlyAdopter.available) {
    return json({ error: 'founder_sold_out', earlyAdopter }, 400)
  }

  const { data: user, error: dbErr } = await supabase
    .from('referral_users')
    .select('stripe_customer_id, plan, subscription_id, subscription_status, lifetime_access')
    .eq('install_id', installId)
    .maybeSingle()

  if (dbErr) {
    console.error('[create-checkout] DB error:', dbErr.message)
    return json({ error: 'Database error' }, 500)
  }

  const hasActiveSub = user?.plan === 'unlimited_paid' && (
    user?.lifetime_access === true ||
    user?.subscription_status === 'active' ||
    user?.subscription_status === 'past_due' ||
    user?.subscription_status === 'lifetime'
  )

  if (hasActiveSub) {
    return json({ error: 'already_subscribed' }, 400)
  }

  let customerId: string | null = user?.stripe_customer_id || null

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

  await supabase
    .from('referral_users')
    .update({ stripe_customer_id: customerId })
    .eq('install_id', installId)

  const successUrl = Deno.env.get('STRIPE_SUCCESS_URL') || 'https://leadexcavator.com/success'
  const cancelUrl  = Deno.env.get('STRIPE_CANCEL_URL')  || 'https://leadexcavator.com/upgrade'

  let session: Stripe.Checkout.Session

  try {
    if (billingInterval === 'lifetime') {
      const priceId = Deno.env.get('STRIPE_PRICE_ID_FOUNDER_LIFETIME')
      if (!priceId) {
        console.error('[create-checkout] STRIPE_PRICE_ID_FOUNDER_LIFETIME not set')
        return json({ error: 'Payment not configured — contact support' }, 500)
      }

      session = await stripe.checkout.sessions.create({
        customer: customerId,
        mode:     'payment',
        line_items: [{ price: priceId, quantity: 1 }],
        metadata: {
          installId,
          planTier:    'founder',
          billingTier: 'founder_lifetime',
          lifetime:    'true',
        },
        success_url: `${successUrl}?session_id={CHECKOUT_SESSION_ID}`,
        cancel_url:  cancelUrl,
        allow_promotion_codes:      true,
        billing_address_collection: 'auto',
      })
    } else {
      let priceId: string | undefined
      let billingTier: string

      if (useFounder) {
        priceId = Deno.env.get('STRIPE_PRICE_ID_FOUNDER_MONTHLY')
        billingTier = 'founder_monthly'
        if (!priceId) {
          console.error('[create-checkout] STRIPE_PRICE_ID_FOUNDER_MONTHLY not set')
          return json({ error: 'Payment not configured — contact support' }, 500)
        }
      } else if (billingInterval === 'yearly') {
        priceId = Deno.env.get('STRIPE_PRICE_ID_YEARLY')
        billingTier = 'pro_yearly'
        if (!priceId) {
          console.error('[create-checkout] STRIPE_PRICE_ID_YEARLY not set')
          return json({ error: 'Payment not configured — contact support' }, 500)
        }
      } else {
        priceId = Deno.env.get('STRIPE_PRICE_ID')
        billingTier = 'pro_monthly'
        if (!priceId) {
          console.error('[create-checkout] STRIPE_PRICE_ID not set')
          return json({ error: 'Payment not configured — contact support' }, 500)
        }
      }

      session = await stripe.checkout.sessions.create({
        customer: customerId,
        mode:     'subscription',
        line_items: [{ price: priceId, quantity: 1 }],
        metadata: { installId, planTier: useFounder ? 'founder' : 'standard', billingTier, billingInterval },
        subscription_data: {
          metadata: { installId, planTier: useFounder ? 'founder' : 'standard', billingTier, billingInterval },
        },
        success_url: `${successUrl}?session_id={CHECKOUT_SESSION_ID}`,
        cancel_url:  cancelUrl,
        allow_promotion_codes:      true,
        billing_address_collection: 'auto',
      })
    }
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e)
    console.error('[create-checkout] Session creation failed:', msg)
    return json({ error: 'Failed to create checkout session' }, 500)
  }

  console.log(
    `[create-checkout] ✓ Session for installId=${installId}`,
    `tier=${useFounder ? 'founder' : 'standard'} interval=${billingInterval}`
  )
  return json({ url: session.url, earlyAdopter: useFounder ? earlyAdopter : undefined })
})
