// ═══════════════════════════════════════════════════════════
// LEAD EXCAVATOR — Supabase Edge Function: /verify-email
//
// Verifică un email folosind ZeroBounce API.
//
// Credit system:
//   • monthly_limit  — resetat la fiecare 30 de zile (din data instalării)
//   • zb_topup_credits — credite cumpărate extra, niciodată resetate
//   • Se consumă mai întâi creditul lunar, apoi topup.
//
// Planuri:
//   free           → 50 verificări / ciclu 30 zile
//   unlimited /
//   unlimited_paid → 250 verificări / ciclu 30 zile (+ topup)
//
// ZeroBounce status → status intern:
//   valid       → valid
//   catch-all   → valid   (reason = catch_all)
//   invalid     → invalid
//   do_not_mail → bounce
//   spamtrap    → bounce
//   abuse       → bounce
//   unknown     → unknown
//
// Required Supabase secret:
//   ZEROBOUNCE_API_KEY  — obținut din zerobounce.net → API Keys
//
// Deploy: supabase functions deploy verify-email
// ═══════════════════════════════════════════════════════════

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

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

// ─── Planuri → limite lunare ───────────────────────────────
const FREE_LIMIT = 50
const PAID_LIMIT = 250

// ─── 30-day rolling cycle start ───────────────────────────
function cycleStart(installedAt: string): string {
  const installed  = new Date(installedAt).getTime()
  const now        = Date.now()
  const elapsed    = now - installed
  const cycle      = 30 * 24 * 60 * 60 * 1000
  const cycleIndex = Math.floor(elapsed / cycle)
  return new Date(installed + cycleIndex * cycle).toISOString().slice(0, 10)
}

// ─── Email format check ───────────────────────────────────
function isValidFormat(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)
}

// ─── ZeroBounce API call ──────────────────────────────────
interface ZbResult {
  status:      'valid' | 'invalid' | 'bounce' | 'unknown'
  reason:      string
  zbStatus:    string
  zbSubStatus: string
}

async function callZeroBounce(email: string): Promise<ZbResult> {
  const apiKey = Deno.env.get('ZEROBOUNCE_API_KEY')
  if (!apiKey) {
    console.error('[verify-email] ZEROBOUNCE_API_KEY not set')
    return { status: 'unknown', reason: 'api_not_configured', zbStatus: '', zbSubStatus: '' }
  }

  const url = `https://api.zerobounce.net/v2/validate?api_key=${encodeURIComponent(apiKey)}&email=${encodeURIComponent(email)}&ip_address=`

  try {
    const resp = await fetch(url, {
      headers: { 'Accept': 'application/json' },
      signal:  AbortSignal.timeout(8000),
    })

    if (!resp.ok) {
      const text = await resp.text()
      console.error(`[verify-email] ZeroBounce HTTP ${resp.status}: ${text}`)
      return { status: 'unknown', reason: 'api_error', zbStatus: '', zbSubStatus: '' }
    }

    const data        = await resp.json()
    const zbStatus    = (data.status     ?? '').toLowerCase()
    const zbSubStatus = (data.sub_status ?? '').toLowerCase()

    let status: ZbResult['status']
    let reason: string

    switch (zbStatus) {
      case 'valid':
        status = 'valid';   reason = 'zb_valid';                      break
      case 'catch-all':
        status = 'valid';   reason = 'catch_all';                     break
      case 'invalid':
        status = 'invalid'; reason = zbSubStatus || 'zb_invalid';     break
      case 'do_not_mail':
        status = 'bounce';  reason = zbSubStatus || 'do_not_mail';    break
      case 'spamtrap':
        status = 'bounce';  reason = 'spamtrap';                      break
      case 'abuse':
        status = 'bounce';  reason = 'abuse';                         break
      default:
        status = 'unknown'; reason = zbSubStatus || 'zb_unknown';     break
    }

    return { status, reason, zbStatus, zbSubStatus }
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e)
    console.error('[verify-email] ZeroBounce fetch error:', msg)
    return { status: 'unknown', reason: 'network_error', zbStatus: '', zbSubStatus: '' }
  }
}

// ─── Log verificare în email_verifications ────────────────
async function logVerification(
  installId:    string,
  email:        string,
  status:       string,
  subStatus:    string,
  sourceUrl?:   string,
  businessName?: string,
): Promise<void> {
  const { error } = await supabase.from('email_verifications').insert({
    install_id:    installId,
    email,
    status,
    sub_status:    subStatus || null,
    source:        'zerobounce',
    verified_at:   new Date().toISOString(),
    source_url:    sourceUrl?.trim() || null,
    business_name: businessName?.trim() || null,
  })
  if (error) console.warn('[verify-email] log insert error:', error.message)
}

// ─── Main Handler ─────────────────────────────────────────
serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS })
  if (req.method !== 'POST')   return json({ error: 'Method not allowed' }, 405)

  let body: Record<string, unknown>
  try { body = await req.json() }
  catch { return json({ error: 'Invalid JSON body' }, 400) }

  const email     = ((body.email     as string) ?? '').trim().toLowerCase()
  const installId = ((body.installId as string) ?? '').trim()
  const sourceUrl = ((body.sourceUrl as string) ?? '').trim()
  const businessName = ((body.businessName as string) ?? '').trim()

  if (!email)     return json({ error: 'email is required' }, 400)
  if (!installId) return json({ error: 'installId is required' }, 400)

  // ── 1. Format rapid ───────────────────────────────────
  if (!isValidFormat(email)) {
    return json({ ok: true, status: 'invalid', reason: 'bad_format', used: 0, limit: FREE_LIMIT, topup_credits: 0 })
  }

  // ── 2. Look up user ───────────────────────────────────
  const { data: user, error: dbErr } = await supabase
    .from('referral_users')
    .select('plan, subscription_status, created_at, email_verif_count, email_verif_month, zb_topup_credits')
    .eq('install_id', installId)
    .maybeSingle()

  if (dbErr) {
    console.error('[verify-email] DB error:', dbErr.message)
    return json({ error: 'Database error' }, 500)
  }
  if (!user) return json({ error: 'User not found' }, 404)

  // ── 3. Plan → limite ──────────────────────────────────
  const plan         = user.plan as string
  const isPremium    = plan === 'unlimited' || plan === 'unlimited_paid'
  const monthlyLimit = isPremium ? PAID_LIMIT : FREE_LIMIT
  const topupCredits = (user.zb_topup_credits as number) ?? 0

  // ── 4. Ciclu 30 de zile + rezervare atomică credit ───
  const installDate  = (user.created_at as string) ?? new Date().toISOString()
  const currentCycle = cycleStart(installDate)
  const storedCycle  = (user.email_verif_month as string) ?? ''
  let   used         = (user.email_verif_count  as number) ?? 0

  // Normalize used to current cycle
  if (storedCycle !== currentCycle) used = 0

  // ── 5. Credit disponibil? (quick pre-check) ──────────
  if (used >= monthlyLimit && topupCredits === 0) {
    return json({
      error:         'monthly_limit_reached',
      status:        null,
      used,
      limit:         monthlyLimit,
      topup_credits: 0,
    }, 429)
  }

  // ── 6. Rezervare atomică credit (CAS) ─────────────────
  // We atomically claim a credit BEFORE calling ZeroBounce to prevent
  // race conditions where parallel requests both pass the limit check.
  let newUsed         = used
  let newTopupCredits = topupCredits
  let reservedTopup   = false

  if (used < monthlyLimit) {
    // Claim one monthly credit atomically:
    // UPDATE only succeeds if the row's count/month haven't changed since we read them.
    let reserveQuery = supabase
      .from('referral_users')
      .update({ email_verif_count: used + 1, email_verif_month: currentCycle })
      .eq('install_id', installId)

    if (storedCycle === currentCycle) {
      // Same cycle: CAS on exact count value
      reserveQuery = reserveQuery.eq('email_verif_count', used)
    } else {
      // New cycle: only update if month hasn't been reset yet by another request
      reserveQuery = reserveQuery.neq('email_verif_month', currentCycle)
    }

    const { data: reserved } = await reserveQuery.select('email_verif_count')

    if (!reserved || reserved.length === 0) {
      // Another request beat us — limit was hit concurrently
      return json({
        error:         'monthly_limit_reached',
        status:        null,
        used,
        limit:         monthlyLimit,
        topup_credits: topupCredits,
      }, 429)
    }

    newUsed = used + 1
  } else {
    // Monthly credits exhausted — use topup atomically
    const { data: reserved } = await supabase
      .from('referral_users')
      .update({ zb_topup_credits: topupCredits - 1 })
      .eq('install_id', installId)
      .eq('zb_topup_credits', topupCredits)  // CAS: only if unchanged
      .select('zb_topup_credits')

    if (!reserved || reserved.length === 0) {
      return json({
        error:         'monthly_limit_reached',
        status:        null,
        used,
        limit:         monthlyLimit,
        topup_credits: 0,
      }, 429)
    }

    reservedTopup   = true
    newTopupCredits = topupCredits - 1
  }

  // ── 7. Apel ZeroBounce ────────────────────────────────
  const result = await callZeroBounce(email)

  // ── 8. Rollback credit dacă apelul a eșuat complet ───
  // If ZeroBounce wasn't actually reached, restore the reserved credit
  if (result.reason === 'network_error' || result.reason === 'api_not_configured') {
    if (reservedTopup) {
      await supabase
        .from('referral_users')
        .update({ zb_topup_credits: topupCredits })
        .eq('install_id', installId)
    } else {
      await supabase
        .from('referral_users')
        .update({ email_verif_count: used, email_verif_month: currentCycle })
        .eq('install_id', installId)
    }
  } else {
    await logVerification(installId, email, result.status, result.zbSubStatus, sourceUrl, businessName)
  }

  const nextReset = new Date(
    new Date(currentCycle).getTime() + 30 * 24 * 60 * 60 * 1000
  ).toISOString().slice(0, 10)

  console.log(
    `[verify-email] ${email} → ${result.status} (${result.reason})`,
    `| used=${newUsed}/${monthlyLimit} topup=${newTopupCredits}`,
    `| install=${installId}`
  )

  return json({
    ok:            true,
    status:        result.status,
    reason:        result.reason,
    used:          newUsed,
    limit:         monthlyLimit,
    topup_credits: newTopupCredits,
    cycleStart:    currentCycle,
    nextReset,
  })
})
