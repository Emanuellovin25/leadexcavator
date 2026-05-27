// ═══════════════════════════════════════════════════════════
// LEAD EXCAVATOR — Supabase Edge Function: /referral
// Handles all referral system operations via a single endpoint.
//
// Actions:
//   register      → create/get user, return referral code + full plan state
//   trackInstall  → record a referral install attribution
//   getStats      → return stats for a user + full plan state
//   checkPlan     → lightweight plan check — returns all fields the client needs
//
// All plan-returning responses now include:
//   plan                — 'free' | 'unlimited' | 'unlimited_paid'
//   bonusExpiresAt      — ISO string or null
//   subscriptionStatus  — 'active' | 'past_due' | 'canceled' | null
//   subscriptionEndsAt  — ISO string or null
//   remainingBonusDays  — integer or null
//
// Deploy: supabase functions deploy referral
// ═══════════════════════════════════════════════════════════

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { getEarlyAdopterStatus } from '../_shared/early-adopter.ts'

// ─── CORS headers (Chrome extensions need these) ──────────
const CORS = {
  'Access-Control-Allow-Origin':  '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

// ─── Supabase client (service role — bypasses RLS) ────────
const supabase = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
)

// ─── Constants ────────────────────────────────────────────
const CODE_CHARS           = 'abcdefghjkmnpqrstuvwxyz23456789' // no ambiguous chars (0/O/1/l/i)
const CODE_LENGTH          = 8
const REWARD_DAYS          = 14
const MAX_REFERRAL_REWARDS = 10

// ─── Helpers ──────────────────────────────────────────────

/** Generate a random CODE_LENGTH alphanumeric code. */
function generateCode(): string {
  let code = ''
  const arr = new Uint8Array(CODE_LENGTH)
  crypto.getRandomValues(arr)
  for (const byte of arr) {
    code += CODE_CHARS[byte % CODE_CHARS.length]
  }
  return code
}

/** Find a referral code that isn't already taken (up to 10 attempts). */
async function uniqueCode(): Promise<string> {
  for (let i = 0; i < 10; i++) {
    const code = generateCode()
    const { data } = await supabase
      .from('referral_users')
      .select('referral_code')
      .eq('referral_code', code)
      .maybeSingle()
    if (!data) return code
  }
  throw new Error('Failed to generate unique referral code after 10 attempts')
}

/** JSON response helper. */
function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json' },
  })
}

/** Error response helper. */
function err(message: string, status = 400): Response {
  return json({ error: message }, status)
}

/**
 * Compute remaining days from a future timestamp.
 * Returns null if no date is set, 0 if expired.
 */
function daysUntil(isoDate: string | null): number | null {
  if (!isoDate) return null
  const diff = Math.ceil(
    (new Date(isoDate).getTime() - Date.now()) / (1000 * 60 * 60 * 24)
  )
  return diff > 0 ? diff : null
}

/** @deprecated Use daysUntil */
function remainingBonusDays(bonusExpiresAt: string | null): number | null {
  return daysUntil(bonusExpiresAt)
}

/**
 * Resolve the effective plan for a user row, handling all expiry cases.
 *
 * Rules:
 *   1. unlimited_paid + active/past_due            → keep unlimited_paid
 *   2. unlimited_paid + canceled + ends_at future  → keep unlimited_paid
 *   3. unlimited_paid + canceled + ends_at past + bonus active → 'unlimited'
 *   4. unlimited_paid + canceled + ends_at past + no bonus    → 'free'
 *   5. unlimited + bonus active                    → keep unlimited
 *   6. unlimited + bonus expired                   → downgrade to 'free'
 *   7. free                                        → free
 *
 * Returns the resolved plan string and whether a DB update is needed.
 */
function resolveEffectivePlan(user: Record<string, unknown>): {
  plan: string
  needsUpdate: boolean
} {
  const plan       = user.plan                 as string
  const subStatus  = user.subscription_status  as string | null
  const subEndsAt  = user.subscription_ends_at as string | null
  const bonusExp   = user.bonus_expires_at     as string | null
  const lifetime   = user.lifetime_access      as boolean | null
  const now        = new Date()

  if (plan === 'unlimited_paid' && lifetime === true) {
    return { plan: 'unlimited_paid', needsUpdate: false }
  }

  if (plan === 'unlimited_paid') {
    // Active or retrying payment → no change needed
    if (subStatus === 'active' || subStatus === 'past_due') {
      return { plan: 'unlimited_paid', needsUpdate: false }
    }

    if (subStatus === 'canceled') {
      // Still within paid billing window
      if (subEndsAt && new Date(subEndsAt) > now) {
        return { plan: 'unlimited_paid', needsUpdate: false }
      }
      // Sub fully lapsed — fall back to bonus if still valid
      if (bonusExp && new Date(bonusExp) > now) {
        return { plan: 'unlimited', needsUpdate: true }
      }
      // Nothing left
      return { plan: 'free', needsUpdate: true }
    }

    // Unknown/null status — keep as-is (webhook will clarify)
    return { plan: 'unlimited_paid', needsUpdate: false }
  }

  if (plan === 'unlimited') {
    if (bonusExp && new Date(bonusExp) > now) {
      return { plan: 'unlimited', needsUpdate: false }
    }
    // Bonus expired
    return { plan: 'free', needsUpdate: true }
  }

  return { plan: 'free', needsUpdate: false }
}

/**
 * Build the standard plan-state response object from a user row.
 * This is what every action returns so the client can sync all fields.
 */
function planResponse(user: Record<string, unknown>, extra: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    plan:               user.plan,
    bonusExpiresAt:     user.bonus_expires_at     ?? null,
    subscriptionStatus: user.subscription_status  ?? null,
    subscriptionEndsAt: user.subscription_ends_at ?? null,
    remainingBonusDays: remainingBonusDays(user.bonus_expires_at as string | null),
    lifetimeAccess:     user.lifetime_access      ?? false,
    billingTier:        user.billing_tier         ?? null,
    ...extra,
  }
}

// ─── Action: register ─────────────────────────────────────
// Creates the user if they don't exist, returns their referral code.
// Called every time the popup opens (idempotent).
//
// Body: { installId: string, email?: string, referredBy?: string }
// Returns: { referralCode, plan, bonusExpiresAt, subscriptionStatus,
//            subscriptionEndsAt, remainingBonusDays }

async function handleRegister(body: Record<string, unknown>): Promise<Response> {
  const installId  = body.installId  as string | undefined
  const email      = body.email      as string | null | undefined
  const referredBy = body.referredBy as string | null | undefined

  if (!installId) return err('installId is required')

  // ── Check if user already exists ──────────────────────
  const { data: existing, error: fetchErr } = await supabase
    .from('referral_users')
    .select('*')
    .eq('install_id', installId)
    .maybeSingle()

  if (fetchErr) return err(fetchErr.message, 500)

  if (existing) {
    // Update email if newly available
    if (email && email !== existing.email) {
      await supabase
        .from('referral_users')
        .update({ email })
        .eq('install_id', installId)
    }

    // Resolve effective plan (handles expired bonus + sub fallback)
    const { plan: resolvedPlan, needsUpdate } = resolveEffectivePlan(existing)
    if (needsUpdate) {
      await supabase
        .from('referral_users')
        .update({ plan: resolvedPlan })
        .eq('install_id', installId)
      existing.plan = resolvedPlan
    }

    return json({
      referralCode: existing.referral_code,
      ...planResponse(existing),
    })
  }

  // ── Create new user ────────────────────────────────────
  const code = await uniqueCode()

  let newUser: Record<string, unknown> | null = null
  for (let attempt = 0; attempt < 3; attempt++) {
    const insertCode = attempt === 0 ? code : await uniqueCode()
    const { data, error: insertErr } = await supabase
      .from('referral_users')
      .insert({
        install_id:    installId,
        email:         email || null,
        referral_code: insertCode,
        referred_by:   referredBy || null,
        plan:          'free',
      })
      .select()
      .single()

    if (!insertErr) { newUser = data; break }
    // Retry only on unique constraint violation (referral_code collision)
    if (insertErr.code !== '23505') return err(insertErr.message, 500)
  }
  if (!newUser) return err('Failed to generate unique referral code', 500)

  // ── Record install attribution if referred ─────────────
  if (referredBy && referredBy !== code) {
    // Validate referrer exists and isn't the same user
    const { data: referrer } = await supabase
      .from('referral_users')
      .select('referral_code')
      .eq('referral_code', referredBy)
      .maybeSingle()

    if (referrer) {
      await supabase
        .from('referral_events')
        .upsert(
          {
            referrer_code:       referredBy,
            referred_install_id: installId,
            event_type:          'install',
          },
          { onConflict: 'referrer_code,referred_install_id', ignoreDuplicates: true }
        )
    }
  }

  return json({
    referralCode:       newUser.referral_code,
    plan:               'free',
    bonusExpiresAt:     null,
    subscriptionStatus: null,
    subscriptionEndsAt: null,
    remainingBonusDays: null,
  })
}

// ─── Action: trackInstall ─────────────────────────────────
// Records that a new user installed via someone's referral link.
// Idempotent — safe to call multiple times.
//
// Body: { referrerCode: string, newInstallId: string }
// Returns: { ok: true }

async function handleTrackInstall(body: Record<string, unknown>): Promise<Response> {
  const referrerCode  = body.referrerCode  as string | undefined
  const newInstallId  = body.newInstallId  as string | undefined

  if (!referrerCode || !newInstallId) {
    return err('referrerCode and newInstallId are required')
  }

  // Validate referrer exists
  const { data: referrer } = await supabase
    .from('referral_users')
    .select('install_id, referral_code')
    .eq('referral_code', referrerCode)
    .maybeSingle()

  if (!referrer) return json({ ok: true, note: 'Referrer not found — skipped' })

  // Prevent self-referral
  if (referrer.install_id === newInstallId) {
    return json({ ok: true, note: 'Self-referral prevented' })
  }

  // Check if referred user already has a different referrer
  const { data: existingUser } = await supabase
    .from('referral_users')
    .select('referred_by')
    .eq('install_id', newInstallId)
    .maybeSingle()

  // Only set referred_by if not already set (first-touch attribution)
  if (existingUser && !existingUser.referred_by) {
    await supabase
      .from('referral_users')
      .update({ referred_by: referrerCode })
      .eq('install_id', newInstallId)
  }

  // Upsert install event (idempotent)
  await supabase
    .from('referral_events')
    .upsert(
      {
        referrer_code:       referrerCode,
        referred_install_id: newInstallId,
        event_type:          'install',
      },
      { onConflict: 'referrer_code,referred_install_id', ignoreDuplicates: true }
    )

  return json({ ok: true })
}

// ─── Action: getStats ─────────────────────────────────────
// Returns referral stats for a user.
//
// Body: { installId: string }
// Returns: { referralCode, plan, bonusExpiresAt, subscriptionStatus,
//            subscriptionEndsAt, remainingBonusDays,
//            stats: { invited, installs, paid, freeDays } }

async function handleGetStats(body: Record<string, unknown>): Promise<Response> {
  const installId = body.installId as string | undefined
  if (!installId) return err('installId is required')

  const { data: user, error: userErr } = await supabase
    .from('referral_users')
    .select('*')
    .eq('install_id', installId)
    .maybeSingle()

  if (userErr) return err(userErr.message, 500)

  // Auto-register if not found — pass referredBy so attribution is preserved
  if (!user) {
    return handleRegister({ installId, referredBy: body.referredBy })
  }

  // Resolve effective plan
  const { plan: resolvedPlan, needsUpdate } = resolveEffectivePlan(user)
  if (needsUpdate) {
    await supabase
      .from('referral_users')
      .update({ plan: resolvedPlan })
      .eq('install_id', installId)
    user.plan = resolvedPlan
  }

  // Get events for this user's referral code
  const { data: events } = await supabase
    .from('referral_events')
    .select('event_type, reward_granted')
    .eq('referrer_code', user.referral_code)

  const allEvents = events || []
  const installs  = allEvents.filter(e => e.event_type === 'install' || e.event_type === 'paid').length
  const paid      = allEvents.filter(e => e.event_type === 'paid').length
  const rewards   = allEvents.filter(e => e.reward_granted === true).length
  const freeDays  = rewards * REWARD_DAYS

  const earlyAdopter = await getEarlyAdopterStatus(supabase)

  return json({
    referralCode: user.referral_code,
    ...planResponse(user),
    earlyAdopter,
    stats: {
      invited:  installs, // everyone who installed counts as "invited"
      installs,
      paid,
      freeDays,
    },
  })
}

// ─── Action: getEarlyAdopterStatus ───────────────────────
// Returns founder deal availability (paid users only count toward cap).
//
// Body: { } (no fields required)
// Returns: { available, paidCount, cap, spotsLeft }

async function handleGetEarlyAdopterStatus(): Promise<Response> {
  const status = await getEarlyAdopterStatus(supabase)
  return json(status)
}

// ─── Action: checkPlan ────────────────────────────────────
// Lightweight plan check (used on popup open to sync plan status).
//
// Body: { installId: string }
// Returns: { plan, bonusExpiresAt, subscriptionStatus,
//            subscriptionEndsAt, remainingBonusDays, referralCode }

async function handleCheckPlan(body: Record<string, unknown>): Promise<Response> {
  const installId = body.installId as string | undefined
  if (!installId) return err('installId is required')

  const { data: user } = await supabase
    .from('referral_users')
    .select('plan, bonus_expires_at, referral_code, subscription_status, subscription_ends_at, lifetime_access, billing_tier')
    .eq('install_id', installId)
    .maybeSingle()

  if (!user) {
    return json({
      plan: 'free', bonusExpiresAt: null,
      subscriptionStatus: null, subscriptionEndsAt: null,
      remainingBonusDays: null,
    })
  }

  // Resolve effective plan (handles expired bonus + sub cancellation fallback)
  const { plan: resolvedPlan, needsUpdate } = resolveEffectivePlan(user)
  if (needsUpdate) {
    await supabase
      .from('referral_users')
      .update({ plan: resolvedPlan })
      .eq('install_id', installId)
    user.plan = resolvedPlan
  }

  return json({
    referralCode: user.referral_code,
    ...planResponse(user),
    earlyAdopter: await getEarlyAdopterStatus(supabase),
  })
}

// ─── Main Handler ─────────────────────────────────────────
serve(async (req: Request) => {
  // Handle CORS preflight
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: CORS })
  }

  if (req.method !== 'POST') {
    return err('Method not allowed', 405)
  }

  let body: Record<string, unknown>
  try {
    body = await req.json()
  } catch {
    return err('Invalid JSON body')
  }

  const action = body.action as string

  try {
    switch (action) {
      case 'register':              return await handleRegister(body)
      case 'trackInstall':          return await handleTrackInstall(body)
      case 'getStats':              return await handleGetStats(body)
      case 'checkPlan':             return await handleCheckPlan(body)
      case 'getEarlyAdopterStatus': return await handleGetEarlyAdopterStatus()
      default:                      return err(`Unknown action: ${action}`)
    }
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : String(e)
    console.error(`[referral] action=${action} error:`, message)
    return err(`Internal error: ${message}`, 500)
  }
})
