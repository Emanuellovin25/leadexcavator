// ═══════════════════════════════════════════════════════════
// LEAD EXCAVATOR — Supabase Edge Function: /stripe-webhook
//
// Handles the full Stripe subscription lifecycle:
//
//   checkout.session.completed       → new subscription activated
//   customer.subscription.updated    → status change (active/past_due/canceled)
//   customer.subscription.deleted    → subscription ended → downgrade to free
//   invoice.payment_succeeded        → renewal confirmed (keep active)
//   invoice.payment_failed           → payment failed → mark past_due
//
// On first payment, referral rewards are also processed.
//
// Setup:
//   1. Deploy: supabase functions deploy stripe-webhook
//   2. Stripe Dashboard → Webhooks → Add endpoint:
//        URL:    https://<project>.supabase.co/functions/v1/stripe-webhook
//        Events: checkout.session.completed
//                customer.subscription.created
//                customer.subscription.updated
//                customer.subscription.deleted
//                invoice.payment_succeeded
//                invoice.payment_failed
//   3. Set secrets:
//        supabase secrets set STRIPE_WEBHOOK_SECRET=whsec_...
//        supabase secrets set STRIPE_SECRET_KEY=sk_live_...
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

const REWARD_DAYS          = 14
const MAX_REFERRAL_REWARDS = 10

// ─── Helper: JSON response ─────────────────────────────────
function respond(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

// ─── Helper: find user by installId, customerId, or email ─
// Returns full row so bonus_expires_at is available for fallback logic.
async function findUser(
  customerId: string | null,
  email: string | null,
  installId: string | null = null
): Promise<{ install_id: string; referred_by: string | null; plan: string; bonus_expires_at: string | null; lifetime_access: boolean | null } | null> {

  const SELECT = 'install_id, referred_by, plan, bonus_expires_at, lifetime_access'

  // 1. Try by installId from metadata (most reliable)
  if (installId) {
    const { data } = await supabase
      .from('referral_users')
      .select(SELECT)
      .eq('install_id', installId)
      .maybeSingle()
    if (data) return data
  }

  // 2. Try by Stripe customer ID
  if (customerId) {
    const { data } = await supabase
      .from('referral_users')
      .select(SELECT)
      .eq('stripe_customer_id', customerId)
      .maybeSingle()
    if (data) return data
  }

  // 3. Try by email (fallback)
  if (email) {
    const { data } = await supabase
      .from('referral_users')
      .select(SELECT)
      .eq('email', email.toLowerCase())
      .maybeSingle()
    if (data) return data
  }

  return null
}

/**
 * Resolve the plan to write when a subscription ends or is downgraded.
 * If the user still has an active referral bonus, fall back to 'unlimited'
 * instead of dropping straight to 'free'.
 */
function resolveDowngradePlan(bonusExpiresAt: string | null): 'unlimited' | 'free' {
  if (bonusExpiresAt && new Date(bonusExpiresAt) > new Date()) {
    return 'unlimited'
  }
  return 'free'
}

// ─── Helper: activate subscription ────────────────────────
async function activateSubscription(
  installId: string,
  customerId: string | null,
  subscriptionId: string | null,
  periodEnd: number | null,
  billingTier: string | null = null
): Promise<void> {
  const update: Record<string, unknown> = {
    plan:                'unlimited_paid',
    subscription_status: 'active',
    is_paid_customer:    true,
  }
  if (customerId)     update.stripe_customer_id   = customerId
  if (subscriptionId) update.subscription_id      = subscriptionId
  if (periodEnd)      update.subscription_ends_at = new Date(periodEnd * 1000).toISOString()
  if (billingTier)    update.billing_tier         = billingTier

  const { error } = await supabase
    .from('referral_users')
    .update(update)
    .eq('install_id', installId)

  if (error) console.error('[stripe-webhook] activateSubscription error:', error.message)
  else console.log(`[stripe-webhook] ✓ Activated for installId=${installId}`)
}

async function activateLifetime(
  installId: string,
  customerId: string | null,
  billingTier: string
): Promise<void> {
  const update: Record<string, unknown> = {
    plan:                'unlimited_paid',
    subscription_status: 'lifetime',
    lifetime_access:     true,
    is_paid_customer:    true,
    billing_tier:        billingTier,
  }
  if (customerId) update.stripe_customer_id = customerId

  const { error } = await supabase
    .from('referral_users')
    .update(update)
    .eq('install_id', installId)

  if (error) console.error('[stripe-webhook] activateLifetime error:', error.message)
  else console.log(`[stripe-webhook] ✓ Lifetime activated for installId=${installId}`)
}

// ─── Helper: update subscription status ───────────────────
async function updateSubscriptionStatus(
  installId: string,
  status: string,
  subscriptionId: string | null,
  periodEnd: number | null,
  downgrade: boolean,
  bonusExpiresAt: string | null = null
): Promise<void> {
  const update: Record<string, unknown> = { subscription_status: status }
  if (subscriptionId) update.subscription_id      = subscriptionId
  if (periodEnd)      update.subscription_ends_at = new Date(periodEnd * 1000).toISOString()

  if (downgrade) {
    // Fall back to referral bonus if still active, otherwise free
    update.plan = resolveDowngradePlan(bonusExpiresAt)
  }

  const { error } = await supabase
    .from('referral_users')
    .update(update)
    .eq('install_id', installId)

  if (error) console.error('[stripe-webhook] updateSubscriptionStatus error:', error.message)
  else {
    const planNote = downgrade ? ` → plan=${update.plan}` : ''
    console.log(`[stripe-webhook] ✓ Status → ${status}${planNote} for installId=${installId}`)
  }
}

// ─── Helper: grant referral reward ────────────────────────
async function grantReferralReward(
  referrerCode: string,
  referredInstallId: string
): Promise<void> {
  const now = new Date()

  // Upsert event row (only inserts if it doesn't exist; leaves reward_granted unchanged if it does)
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
    console.log(`[stripe-webhook] Reward already granted for ${referrerCode} → ${referredInstallId}`)
    return
  }

  // Cap check: max MAX_REFERRAL_REWARDS rewarded referrals per account
  const { count: rewardCount } = await supabase
    .from('referral_events')
    .select('id', { count: 'exact', head: true })
    .eq('referrer_code', referrerCode)
    .eq('reward_granted', true)

  if ((rewardCount ?? 1) > MAX_REFERRAL_REWARDS) {
    console.log(`[stripe-webhook] Referral cap (${MAX_REFERRAL_REWARDS}) reached for ${referrerCode} — no bonus`)
    // Roll back the claim flag so it doesn't count as rewarded
    await supabase.from('referral_events')
      .update({ reward_granted: false })
      .eq('referrer_code', referrerCode)
      .eq('referred_install_id', referredInstallId)
    return
  }

  // Get referrer's current bonus
  const { data: referrer } = await supabase
    .from('referral_users')
    .select('plan, bonus_expires_at')
    .eq('referral_code', referrerCode)
    .maybeSingle()

  if (!referrer) {
    console.warn(`[stripe-webhook] Referrer not found: ${referrerCode}`)
    return
  }

  // Stack bonus days on top of any existing bonus
  const currentBonus = referrer.bonus_expires_at ? new Date(referrer.bonus_expires_at) : null
  const base         = currentBonus && currentBonus > now ? currentBonus : now
  const newExpiry    = new Date(base.getTime() + REWARD_DAYS * 24 * 60 * 60 * 1000)

  // Only upgrade plan if referrer is not already a paying subscriber
  const planUpdate: Record<string, unknown> = { bonus_expires_at: newExpiry.toISOString() }
  if (referrer.plan !== 'unlimited_paid') planUpdate.plan = 'unlimited'

  await supabase
    .from('referral_users')
    .update(planUpdate)
    .eq('referral_code', referrerCode)

  console.log(
    `[stripe-webhook] ✓ Granted ${REWARD_DAYS} days to ${referrerCode}`,
    `(expires: ${newExpiry.toISOString()})`
  )
}

// ─── Event: checkout.session.completed (TOPUP) ────────────
// Adaugă credite ZeroBounce dacă metadata.topup === 'true'.
async function handleTopupCompleted(
  session: Stripe.Checkout.Session,
  installId: string
): Promise<void> {
  const credits = parseInt(session.metadata?.credits ?? '500', 10)

  // Adaugăm creditele atomic cu increment SQL
  const { error } = await supabase.rpc('increment_topup_credits', {
    p_install_id: installId,
    p_amount:     credits,
  })

  if (error) {
    // Fallback: use a raw SQL increment to keep it atomic (avoids TOCTOU race on concurrent retries)
    const { error: fallbackErr } = await supabase.rpc('increment_topup_credits_raw', {
      p_install_id: installId,
      p_amount:     credits,
    })

    if (fallbackErr) {
      console.error(`[stripe-webhook] Both rpc and fallback failed for installId=${installId}:`, fallbackErr.message)
    } else {
      console.warn(`[stripe-webhook] rpc fallback (atomic) — added ${credits} topup credits to installId=${installId}`)
    }
  } else {
    console.log(`[stripe-webhook] ✓ Topup +${credits} credite pentru installId=${installId}`)
  }
}

// ─── Event: checkout.session.completed ────────────────────
// A user completed Stripe Checkout — subscription or topup.
async function handleCheckoutCompleted(event: Stripe.Event): Promise<void> {
  const session    = event.data.object as Stripe.Checkout.Session
  const customerId = (session.customer as string) || null
  const email      = session.customer_email || null
  const installId  = session.metadata?.installId || null
  const subId      = (session.subscription as string) || null

  // ── Topup flow ────────────────────────────────────────
  if (session.metadata?.topup === 'true') {
    if (!installId) {
      console.warn('[stripe-webhook] topup session fără installId')
      return
    }
    await handleTopupCompleted(session, installId)
    return
  }

  // ── Subscription / lifetime flow ─────────────────────
  let user = await findUser(customerId, email, installId)
  if (!user) {
    if (!installId) {
      console.error('[stripe-webhook] checkout.session.completed — no matching user and no installId',
        { customerId, email })
      return
    }
    console.warn('[stripe-webhook] checkout.session.completed — user not found, auto-inserting',
      { customerId, email, installId })
    const { error: insertErr } = await supabase
      .from('referral_users')
      .insert({ install_id: installId, email: email?.toLowerCase() ?? null, plan: 'free', stripe_customer_id: customerId })
    if (insertErr) {
      console.error('[stripe-webhook] Auto-insert failed:', insertErr.message)
      return
    }
    user = await findUser(null, null, installId)
    if (!user) {
      console.error('[stripe-webhook] User still not found after auto-insert — aborting')
      return
    }
  }

  const billingTier = session.metadata?.billingTier as string | undefined

  // ── Founder lifetime (one-time payment) ──────────────
  if (session.mode === 'payment' && session.metadata?.lifetime === 'true') {
    await activateLifetime(user.install_id, customerId, billingTier || 'founder_lifetime')
    if (user.referred_by) {
      await grantReferralReward(user.referred_by, user.install_id)
    }
    return
  }

  // Get subscription period end
  let periodEnd: number | null = null
  if (subId) {
    try {
      const sub = await stripe.subscriptions.retrieve(subId)
      periodEnd = sub.current_period_end
    } catch (_) { /* non-critical */ }
  }

  await activateSubscription(user.install_id, customerId, subId, periodEnd, billingTier || null)

  // Trigger referral reward if they were referred
  if (user.referred_by) {
    await grantReferralReward(user.referred_by, user.install_id)
  }
}

// ─── Event: customer.subscription.updated ─────────────────
// Status changed — active/past_due/canceled/unpaid.
async function handleSubscriptionUpdated(event: Stripe.Event): Promise<void> {
  const sub        = event.data.object as Stripe.Subscription
  const customerId = (sub.customer as string) || null
  const subId      = sub.id
  const status     = sub.status
  const periodEnd  = sub.current_period_end
  const installId  = sub.metadata?.installId || null

  let email: string | null = null
  if (customerId) {
    try {
      const customer = await stripe.customers.retrieve(customerId)
      if (!customer.deleted) email = customer.email || null
    } catch (_) { /* non-critical */ }
  }

  const user = await findUser(customerId, email, installId)
  if (!user) {
    console.warn('[stripe-webhook] subscription.updated — no matching user',
      { customerId, subId, status })
    return
  }

  if (user.lifetime_access === true) {
    console.log('[stripe-webhook] subscription.updated — skipped (lifetime access)')
    return
  }

  if (status === 'active') {
    // Re-activated (e.g. payment recovered after past_due)
    await activateSubscription(user.install_id, customerId, subId, periodEnd)
  } else {
    // 'canceled' / 'unpaid' → downgrade (with bonus fallback)
    // 'past_due' → keep access during Stripe's retry window
    const shouldDowngrade = ['canceled', 'unpaid'].includes(status)
    await updateSubscriptionStatus(
      user.install_id, status, subId, periodEnd,
      shouldDowngrade, user.bonus_expires_at
    )
  }
}

// ─── Event: customer.subscription.deleted ─────────────────
// Subscription fully canceled — downgrade to free immediately.
async function handleSubscriptionDeleted(event: Stripe.Event): Promise<void> {
  const sub        = event.data.object as Stripe.Subscription
  const customerId = (sub.customer as string) || null
  const subId      = sub.id
  const installId  = sub.metadata?.installId || null

  let email: string | null = null
  if (customerId) {
    try {
      const customer = await stripe.customers.retrieve(customerId)
      if (!customer.deleted) email = customer.email || null
    } catch (_) { /* non-critical */ }
  }

  const user = await findUser(customerId, email, installId)
  if (!user) {
    console.warn('[stripe-webhook] subscription.deleted — no matching user', { customerId, subId })
    return
  }

  if (user.lifetime_access === true) {
    console.log('[stripe-webhook] subscription.deleted — skipped (lifetime access)')
    return
  }

  // Fall back to referral bonus if still active, otherwise free
  const fallbackPlan = resolveDowngradePlan(user.bonus_expires_at)

  await supabase
    .from('referral_users')
    .update({
      plan:                fallbackPlan,
      subscription_status: 'canceled',
      subscription_id:     subId,
    })
    .eq('install_id', user.install_id)

  console.log(
    `[stripe-webhook] ✓ Subscription deleted → plan=${fallbackPlan}`,
    `for installId=${user.install_id}`
  )
}

// ─── Event: invoice.payment_succeeded ─────────────────────
// Covers initial payment and monthly renewals.
async function handleInvoicePaymentSucceeded(event: Stripe.Event): Promise<void> {
  const invoice    = event.data.object as Stripe.Invoice
  const customerId = (invoice.customer as string) || null
  const email      = invoice.customer_email || null
  const subId      = (invoice.subscription as string) || null

  if (!subId) return // not a subscription invoice

  const user = await findUser(customerId, email, null)
  if (!user) {
    console.log(`[stripe-webhook] invoice.payment_succeeded — no matching user (customer=${customerId})`)
    return
  }

  // Fetch current period end
  let periodEnd: number | null = null
  try {
    const sub = await stripe.subscriptions.retrieve(subId)
    periodEnd = sub.current_period_end
  } catch (_) { /* non-critical */ }

  await activateSubscription(user.install_id, customerId, subId, periodEnd)

  // First payment only: grant referral reward
  if (invoice.billing_reason === 'subscription_create' && user.referred_by) {
    await grantReferralReward(user.referred_by, user.install_id)
  }
}

// ─── Event: invoice.payment_failed ────────────────────────
// Payment failed — mark past_due, keep access during Stripe's retry window.
// Stripe will fire subscription.deleted if all retries are exhausted.
async function handleInvoicePaymentFailed(event: Stripe.Event): Promise<void> {
  const invoice    = event.data.object as Stripe.Invoice
  const customerId = (invoice.customer as string) || null
  const email      = invoice.customer_email || null
  const subId      = (invoice.subscription as string) || null

  if (!subId) return

  const user = await findUser(customerId, email, null)
  if (!user) {
    console.log(`[stripe-webhook] invoice.payment_failed — no matching user (customer=${customerId})`)
    return
  }

  // Mark past_due — do NOT downgrade yet
  await supabase
    .from('referral_users')
    .update({ subscription_status: 'past_due' })
    .eq('install_id', user.install_id)

  console.log(`[stripe-webhook] ⚠ Payment failed — marked past_due for installId=${user.install_id}`)
}

// ─── Main Handler ─────────────────────────────────────────
serve(async (req: Request) => {
  if (req.method !== 'POST') {
    return new Response('Method not allowed', { status: 405 })
  }

  const signature     = req.headers.get('stripe-signature')
  const webhookSecret = Deno.env.get('STRIPE_WEBHOOK_SECRET')

  if (!webhookSecret) {
    console.error('[stripe-webhook] STRIPE_WEBHOOK_SECRET not set')
    return new Response('Webhook secret not configured', { status: 500 })
  }

  // Verify Stripe signature
  let event: Stripe.Event
  try {
    const body = await req.text()
    event = await stripe.webhooks.constructEventAsync(body, signature!, webhookSecret)
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : String(e)
    console.error('[stripe-webhook] Signature verification failed:', msg)
    return new Response(`Webhook Error: ${msg}`, { status: 400 })
  }

  console.log(`[stripe-webhook] Received: ${event.type}`)

  try {
    switch (event.type) {
      case 'checkout.session.completed':
        await handleCheckoutCompleted(event)
        break

      case 'customer.subscription.updated':
        await handleSubscriptionUpdated(event)
        break

      case 'customer.subscription.deleted':
        await handleSubscriptionDeleted(event)
        break

      case 'invoice.payment_succeeded':
        await handleInvoicePaymentSucceeded(event)
        break

      case 'invoice.payment_failed':
        await handleInvoicePaymentFailed(event)
        break

      default:
        return respond({ received: true, skipped: `unhandled: ${event.type}` })
    }
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : String(e)
    console.error(`[stripe-webhook] Handler error for ${event.type}:`, msg)
    // Always return 200 to Stripe — log errors for investigation
    return respond({ received: true, handler_error: msg })
  }

  return respond({ received: true })
})
