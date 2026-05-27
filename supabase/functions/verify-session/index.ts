// ═══════════════════════════════════════════════════════════
// LEAD EXCAVATOR — Supabase Edge Function: /verify-session
//
// Called by the extension after the user completes Stripe Checkout
// and lands on the success page (success_url?session_id=...).
//
// Flow:
//   1. Extension sends { sessionId, installId }
//   2. Function retrieves the Stripe session and subscription
//   3. Finds the user record (by installId, customerId, or email)
//   4. Sets plan = 'unlimited_paid', subscription_status = 'active'
//   5. Returns full plan state for local sync
//
// Required Supabase Secrets:
//   STRIPE_SECRET_KEY — sk_live_... (or sk_test_...)
//
// Deploy: supabase functions deploy verify-session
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

// ─── CORS headers ─────────────────────────────────────────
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

// ─── Helper: compute remaining bonus days ─────────────────
function remainingBonusDays(bonusExpiresAt: string | null): number | null {
  if (!bonusExpiresAt) return null
  const diff = Math.ceil(
    (new Date(bonusExpiresAt).getTime() - Date.now()) / (1000 * 60 * 60 * 24)
  )
  return diff > 0 ? diff : null
}

// ─── Main Handler ─────────────────────────────────────────
serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS })
  if (req.method !== 'POST')   return json({ error: 'Method not allowed' }, 405)

  let body: Record<string, unknown>
  try {
    body = await req.json()
  } catch {
    return json({ error: 'Invalid JSON body' }, 400)
  }

  const sessionId = (body.sessionId as string | undefined)?.trim()
  const installId = (body.installId as string | undefined)?.trim()

  if (!sessionId) return json({ error: 'sessionId is required' }, 400)
  if (!installId) return json({ error: 'installId is required' }, 400)

  // ── 1. Retrieve session from Stripe ───────────────────
  let session: Stripe.Checkout.Session
  try {
    session = await stripe.checkout.sessions.retrieve(sessionId, {
      expand: ['subscription', 'customer'],
    })
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e)
    console.error('[verify-session] Stripe session retrieve failed:', msg)
    return json({ error: 'Failed to retrieve checkout session' }, 400)
  }

  // Validate session was paid
  if (session.payment_status !== 'paid' && session.status !== 'complete') {
    console.warn('[verify-session] Session not paid:', session.payment_status, session.status)
    return json({ error: 'Payment not completed' }, 400)
  }

  const customerId     = typeof session.customer === 'string'
    ? session.customer
    : (session.customer as Stripe.Customer | null)?.id ?? null

  const customerEmail  = session.customer_email
    ?? (session.customer as Stripe.Customer | null)?.email
    ?? null

  const subscription   = session.subscription as Stripe.Subscription | null
  const subscriptionId = subscription?.id ?? null
  const periodEnd      = subscription?.current_period_end ?? null
  const isLifetime     = session.mode === 'payment' && session.metadata?.lifetime === 'true'
  const billingTier    = (session.metadata?.billingTier as string | undefined) || null

  // ── 2. Find user by installId, customerId, or email ───
  const SELECT = 'install_id, plan, bonus_expires_at, referred_by, referral_code'

  let user: Record<string, unknown> | null = null

  // First try installId (most reliable — sent from extension)
  const { data: byInstall } = await supabase
    .from('referral_users')
    .select(SELECT)
    .eq('install_id', installId)
    .maybeSingle()

  if (byInstall) {
    user = byInstall
  } else if (customerId) {
    const { data: byCust } = await supabase
      .from('referral_users')
      .select(SELECT)
      .eq('stripe_customer_id', customerId)
      .maybeSingle()
    if (byCust) user = byCust
  }

  if (!user && customerEmail) {
    const { data: byEmail } = await supabase
      .from('referral_users')
      .select(SELECT)
      .eq('email', customerEmail.toLowerCase())
      .maybeSingle()
    if (byEmail) user = byEmail
  }

  if (!user) {
    console.warn('[verify-session] No user found for installId:', installId,
      'customerId:', customerId, 'email:', customerEmail)
    return json({ error: 'User not found — please contact support' }, 404)
  }

  const resolvedInstallId = user.install_id as string

  // ── 3. Update user record ──────────────────────────────
  const update: Record<string, unknown> = {
    plan:                'unlimited_paid',
    subscription_status: isLifetime ? 'lifetime' : 'active',
    is_paid_customer:    true,
  }
  if (customerId)     update.stripe_customer_id   = customerId
  if (subscriptionId) update.subscription_id      = subscriptionId
  if (periodEnd)      update.subscription_ends_at = new Date(periodEnd * 1000).toISOString()
  if (customerEmail)  update.email                = customerEmail.toLowerCase()
  if (billingTier)    update.billing_tier         = billingTier
  if (isLifetime)     update.lifetime_access      = true

  const { error: updateErr } = await supabase
    .from('referral_users')
    .update(update)
    .eq('install_id', resolvedInstallId)

  if (updateErr) {
    console.error('[verify-session] DB update failed:', updateErr.message)
    return json({ error: 'Failed to update subscription status' }, 500)
  }

  console.log(`[verify-session] ✓ Verified and activated for installId=${resolvedInstallId}`)

  // ── 4. Grant referral reward if applicable ─────────────
  const referredBy = user.referred_by as string | null
  if (referredBy) {
    try {
      await grantReferralReward(referredBy, resolvedInstallId)
    } catch (e) {
      // Non-critical — log and continue
      console.warn('[verify-session] Referral reward failed:', (e as Error).message)
    }
  }

  // ── 5. Fetch final state and return ───────────────────
  const { data: fresh } = await supabase
    .from('referral_users')
    .select('plan, bonus_expires_at, subscription_status, subscription_ends_at, lifetime_access, billing_tier')
    .eq('install_id', resolvedInstallId)
    .maybeSingle()

  const finalPlan       = fresh?.plan               ?? 'unlimited_paid'
  const bonusExpiresAt  = fresh?.bonus_expires_at   ?? null
  const subStatus       = fresh?.subscription_status ?? 'active'
  const subEndsAt       = fresh?.subscription_ends_at ?? null

  return json({
    ok:                 true,
    plan:               finalPlan,
    bonusExpiresAt:     bonusExpiresAt,
    subscriptionStatus: subStatus,
    subscriptionEndsAt: subEndsAt,
    remainingBonusDays: remainingBonusDays(bonusExpiresAt),
    lifetimeAccess:     fresh?.lifetime_access ?? false,
    billingTier:        fresh?.billing_tier ?? null,
  })
})

// ─── Referral reward (idempotent) ─────────────────────────
const REWARD_DAYS = 14

async function grantReferralReward(
  referrerCode: string,
  referredInstallId: string
): Promise<void> {
  const now = new Date()

  // Upsert event row (only inserts if it doesn't exist)
  await supabase.from('referral_events').upsert(
    {
      referrer_code:       referrerCode,
      referred_install_id: referredInstallId,
      event_type:          'paid',
      reward_granted:      false,
    },
    { onConflict: 'referrer_code,referred_install_id', ignoreDuplicates: true }
  )

  // Atomic claim: only succeeds if reward_granted is still false (prevents double-grant on concurrent calls)
  const { data: claimed } = await supabase
    .from('referral_events')
    .update({ reward_granted: true, event_type: 'paid', converted_at: now.toISOString() })
    .eq('referrer_code', referrerCode)
    .eq('referred_install_id', referredInstallId)
    .eq('reward_granted', false)   // ← CAS guard
    .select('id')

  if (!claimed || claimed.length === 0) {
    console.log(`[verify-session] Reward already granted for ${referrerCode} → ${referredInstallId}`)
    return
  }

  const { data: referrer } = await supabase
    .from('referral_users')
    .select('plan, bonus_expires_at')
    .eq('referral_code', referrerCode)
    .maybeSingle()

  if (!referrer) return

  const currentBonus = referrer.bonus_expires_at ? new Date(referrer.bonus_expires_at) : null
  const base         = currentBonus && currentBonus > now ? currentBonus : now
  const newExpiry    = new Date(base.getTime() + REWARD_DAYS * 24 * 60 * 60 * 1000)

  const planUpdate: Record<string, unknown> = { bonus_expires_at: newExpiry.toISOString() }
  if (referrer.plan !== 'unlimited_paid') planUpdate.plan = 'unlimited'

  await supabase
    .from('referral_users')
    .update(planUpdate)
    .eq('referral_code', referrerCode)

  console.log(`[verify-session] ✓ Referral reward granted to ${referrerCode}`)
}
