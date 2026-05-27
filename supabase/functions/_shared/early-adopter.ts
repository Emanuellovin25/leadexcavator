// Shared early-adopter helpers for Edge Functions.
// Cap must match utils/config.js → EARLY_ADOPTER_PAID_USER_CAP

import { SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2'

export const EARLY_ADOPTER_PAID_USER_CAP = 250

export type EarlyAdopterStatus = {
  available: boolean
  paidCount: number
  cap: number
  spotsLeft: number
}

/** Count paying customers (founder + PRO + lifetime). Free installs are excluded. */
export async function countPaidCustomers(supabase: SupabaseClient): Promise<number> {
  const { count, error } = await supabase
    .from('referral_users')
    .select('id', { count: 'exact', head: true })
    .eq('is_paid_customer', true)

  if (error) throw new Error(`count_paid_customers failed: ${error.message}`)
  return count ?? 0
}

export async function getEarlyAdopterStatus(supabase: SupabaseClient): Promise<EarlyAdopterStatus> {
  const paidCount = await countPaidCustomers(supabase)
  const cap = EARLY_ADOPTER_PAID_USER_CAP
  const spotsLeft = Math.max(0, cap - paidCount)
  return {
    available: spotsLeft > 0,
    paidCount,
    cap,
    spotsLeft,
  }
}

/** Mark user as a paying customer (idempotent). */
export async function markPaidCustomer(
  supabase: SupabaseClient,
  installId: string,
  billingTier: string,
  lifetime = false
): Promise<void> {
  const update: Record<string, unknown> = {
    is_paid_customer: true,
    billing_tier:     billingTier,
  }
  if (lifetime) {
    update.lifetime_access     = true
    update.subscription_status = 'lifetime'
    update.plan                = 'unlimited_paid'
  }

  const { error } = await supabase
    .from('referral_users')
    .update(update)
    .eq('install_id', installId)

  if (error) throw new Error(`markPaidCustomer failed: ${error.message}`)
}
