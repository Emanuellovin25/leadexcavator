// ═══════════════════════════════════════════════════════════
// LEAD EXCAVATOR — Supabase Edge Function: /check-email-basic
//
// Free basic email validation — no ZeroBounce, no credits consumed.
// Checks format + domain DNS/MX records.
//
// Status mapping:
//   basic_valid   — format OK and domain has MX (or A fallback)
//   basic_invalid — bad format, unknown domain, or no mail records
//   unknown       — DNS lookup failed unexpectedly
//
// Deploy: supabase functions deploy check-email-basic
// ═══════════════════════════════════════════════════════════

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'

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

function isValidFormat(email: string): boolean {
  if (!email || email.length > 254) return false
  const at = email.lastIndexOf('@')
  if (at <= 0 || at === email.length - 1) return false
  const local  = email.slice(0, at)
  const domain = email.slice(at + 1)
  if (local.length > 64 || local.startsWith('.') || local.endsWith('.') || local.includes('..')) return false
  if (!/^[a-z0-9](?:[a-z0-9._%+-]*[a-z0-9])?$/.test(local)) return false
  if (domain.startsWith('.') || domain.endsWith('.') || domain.includes('..')) return false
  return /^[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?\.[a-z]{2,63}$/.test(domain)
}

async function domainAcceptsMail(domain: string): Promise<{ ok: boolean; reason: string }> {
  try {
    const mx = await Deno.resolveDns(domain, 'MX')
    if (mx && mx.length > 0) return { ok: true, reason: 'mx_found' }
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e)
    if (/NXDOMAIN|not found|ENOTFOUND/i.test(msg)) {
      return { ok: false, reason: 'domain_not_found' }
    }
  }

  // Some domains use A/AAAA for mail when no MX is published
  try {
    const a = await Deno.resolveDns(domain, 'A')
    if (a && a.length > 0) return { ok: true, reason: 'a_record_fallback' }
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e)
    if (/NXDOMAIN|not found|ENOTFOUND/i.test(msg)) {
      return { ok: false, reason: 'domain_not_found' }
    }
  }

  return { ok: false, reason: 'no_mx' }
}

serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS })
  if (req.method !== 'POST')   return json({ error: 'Method not allowed' }, 405)

  let body: Record<string, unknown>
  try { body = await req.json() }
  catch { return json({ error: 'Invalid JSON body' }, 400) }

  const email = ((body.email as string) ?? '').trim().toLowerCase()
  if (!email) return json({ error: 'email is required' }, 400)

  if (!isValidFormat(email)) {
    return json({ ok: true, status: 'basic_invalid', reason: 'bad_format' })
  }

  const domain = email.slice(email.lastIndexOf('@') + 1)

  try {
    const mail = await domainAcceptsMail(domain)
    if (mail.ok) {
      return json({ ok: true, status: 'basic_valid', reason: mail.reason })
    }
    return json({ ok: true, status: 'basic_invalid', reason: mail.reason })
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e)
    console.error('[check-email-basic] DNS error:', msg)
    return json({ ok: true, status: 'unknown', reason: 'dns_error' })
  }
})
