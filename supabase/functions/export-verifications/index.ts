// ═══════════════════════════════════════════════════════════
// LEAD EXCAVATOR — Supabase Edge Function: /export-verifications
//
// Exportă istoricul verificărilor ZeroBounce ca CSV:
//   email, status, reason (ZeroBounce sub_status), source, verified_at,
//   source_url, business_name
//
// source_url / business_name sunt populate când verificarea pornește din
// scan/bulk/Maps (context trimis de extensie). Înregistrările vechi pot
// avea aceste coloane goale.
//
// Flow:
//   1. Extension trimite POST { installId }
//   2. Funcția citește email_verifications pentru acel installId
//   3. Returnează CSV cu header
//
// Deploy: supabase functions deploy export-verifications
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

function jsonError(msg: string, status = 400): Response {
  return new Response(JSON.stringify({ error: msg }), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json' },
  })
}

// ─── Escape CSV field ─────────────────────────────────────
function csvField(val: string | null | undefined): string {
  const s = (val ?? '').toString()
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`
  }
  return s
}

serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS })
  if (req.method !== 'POST')   return jsonError('Method not allowed', 405)

  let body: Record<string, unknown>
  try { body = await req.json() }
  catch { return jsonError('Invalid JSON body') }

  const installId = ((body.installId as string) ?? '').trim()
  if (!installId) return jsonError('installId is required')

  // ── Verificăm că utilizatorul există ──────────────────
  const { data: user } = await supabase
    .from('referral_users')
    .select('plan')
    .eq('install_id', installId)
    .maybeSingle()

  if (!user) return jsonError('User not found', 404)

  // ── Citim verificările ────────────────────────────────
  const { data, error } = await supabase
    .from('email_verifications')
    .select('email, status, sub_status, source, verified_at, source_url, business_name')
    .eq('install_id', installId)
    .order('verified_at', { ascending: false })
    .limit(10000)   // max 10k rânduri per export

  if (error) {
    console.error('[export-verifications] DB error:', error.message)
    return jsonError('Database error', 500)
  }

  // ── Construim CSV ─────────────────────────────────────
  const header = 'email,status,reason,source,verified_at,source_url,business_name'
  const rows   = (data ?? []).map(row =>
    [
      csvField(row.email),
      csvField(row.status),
      csvField(row.sub_status),
      csvField(row.source),
      csvField(row.verified_at),
      csvField(row.source_url),
      csvField(row.business_name),
    ].join(',')
  )
  const csv = [header, ...rows].join('\r\n')

  const filename = `verifications_${new Date().toISOString().slice(0, 10)}.csv`

  return new Response(csv, {
    status: 200,
    headers: {
      ...CORS,
      'Content-Type':        'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${filename}"`,
    },
  })
})
