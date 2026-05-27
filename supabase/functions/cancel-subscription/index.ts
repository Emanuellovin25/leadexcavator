// ═══════════════════════════════════════════════════════════
// LEAD EXCAVATOR — Supabase Edge Function: /cancel-subscription
//
// Cancels the user's active Stripe subscription at period end.
// The user keeps Unlimited access until the current billing period ends.
//
// Flow:
//   1. Extension sends { installId }
//   2. Function looks up the user's subscription_id
//   3. Calls stripe.subscriptions.update({ cancel_at_period_end: true })
//   4. Updates subscription_status = 'canceled' in DB
//   5. Returns updated plan state with subscriptionEndsAt
//
// Required Supabase Secrets:
//   STRIPE_SECRET_KEY — sk_live_... (or sk_test_...)
//
// Deploy: supabase functions deploy cancel-subscription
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
  return diff > 0 ? diff : 0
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

  const installId = (body.installId as string | undefined)?.trim()
  if (!installId) return json({ error: 'installId is required' }, 400)

  // ── 1. Look up user ───────────────────────────────────
  const { data: user, error: dbErr } = await supabase
    .from('referral_users')
    .select('plan, subscription_id, subscription_status, subscription_ends_at, bonus_expires_at, lifetime_access')
    .eq('install_id', installId)
    .maybeSingle()

  if (dbErr) {
    console.error('[cancel-subscription] DB error:', dbErr.message)
    return json({ error: 'Database error' }, 500)
  }

  if (!user) {
    return json({ error: 'User not found' }, 404)
  }

  if (user.lifetime_access === true) {
    return json({ error: 'lifetime_no_subscription' }, 400)
  }

  // ── 2. Validate state ────────────────────────────────
  if (user.plan !== 'unlimited_paid') {
    return json({ error: 'No active paid subscription' }, 400)
  }

  if (!user.subscription_id) {
    return json({ error: 'No subscription ID found — contact support' }, 400)
  }

  // Already canceled at period end — return current state
  if (user.subscription_status === 'canceled') {
    return json({
      ok:                 true,
      plan:               user.plan,
      bonusExpiresAt:     user.bonus_expires_at     ?? null,
      subscriptionStatus: user.subscription_status  ?? null,
      subscriptionEndsAt: user.subscription_ends_at ?? null,
      remainingBonusDays: remainingBonusDays(user.bonus_expires_at),
      note:               'Subscription already canceled',
    })
  }

  // ── 3. Cancel at period end in Stripe ─────────────────
  let updatedSub: Stripe.Subscription
  try {
    updatedSub = await stripe.subscriptions.update(user.subscription_id, {
      cancel_at_period_end: true,
    })
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e)
    console.error('[cancel-subscription] Stripe update failed:', msg)
    return json({ error: 'Failed to cancel subscription — please try again' }, 500)
  }

  const periodEnd    = updatedSub.current_period_end
  const endsAtISO    = new Date(periodEnd * 1000).toISOString()
  const finalStatus  = 'canceled'

  // ── 4. Update DB ──────────────────────────────────────
  const { error: updateErr } = await supabase
    .from('referral_users')
    .update({
      subscription_status: finalStatus,
      subscription_ends_at: endsAtISO,
    })
    .eq('install_id', installId)

  if (updateErr) {
    console.error('[cancel-subscription] DB update failed:', updateErr.message)
    // Stripe is already updated — log the error but don't fail the response.
    // The webhook will reconcile the DB state when the period ends.
  }

  console.log(
    `[cancel-subscription] ✓ Canceled at period end for installId=${installId}`,
    `ends_at=${endsAtISO}`
  )

  // ── 5. Return updated plan state ─────────────────────
  // Note: plan stays 'unlimited_paid' because access is active until period end.
  // The webhook (customer.subscription.deleted) will downgrade when it truly ends.
  return json({
    ok:                 true,
    plan:               'unlimited_paid',
    bonusExpiresAt:     user.bonus_expires_at ?? null,
    subscriptionStatus: finalStatus,
    subscriptionEndsAt: endsAtISO,
    remainingBonusDays: remainingBonusDays(user.bonus_expires_at),
  })
})
