# ZeroBounce Integration — Pași Manuali

Tot codul a fost generat. Tu trebuie să faci doar pașii de mai jos.

---

## PASUL 1 — Cont ZeroBounce + API Key

1. Mergi la [zerobounce.net](https://www.zerobounce.net) și creează cont (sau loghează-te)
2. Dashboard → **API Keys** → copiază API Key-ul

---

## PASUL 2 — Supabase Secrets

Rulează în terminal (în folderul proiectului, unde ai `supabase/`):

```bash
supabase secrets set ZEROBOUNCE_API_KEY=<cheia_ta_de_la_zerobounce>
```

---

## PASUL 3 — Produs Stripe pentru Top-up ($5.99 one-time)

1. Mergi în [Stripe Dashboard](https://dashboard.stripe.com) → **Products** → **Add product**
2. Name: `Email Verification Top-up`
3. Price: `$5.99` — **One time** (nu recurring!)
4. Copiază **Price ID** (format: `price_xxxxx`)
5. Rulează:

```bash
supabase secrets set STRIPE_PRICE_ID_TOPUP=price_xxxxx
```

---

## PASUL 4 — Deploy Edge Functions

```bash
supabase functions deploy verify-email
supabase functions deploy create-topup-session
supabase functions deploy stripe-webhook
supabase functions deploy export-verifications
```

---

## PASUL 5 — SQL Migration în Supabase

1. Mergi în **Supabase Dashboard** → SQL Editor → **New query**
2. Copiază și rulează DOAR secțiunea de mai jos (din `schema.sql`):

```sql
-- ZeroBounce Integration Migration

ALTER TABLE referral_users
  ADD COLUMN IF NOT EXISTS zb_topup_credits INT NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS email_verifications (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  install_id  TEXT        NOT NULL,
  email       TEXT        NOT NULL,
  status      TEXT        NOT NULL,
  sub_status  TEXT,
  source      TEXT        NOT NULL DEFAULT 'zerobounce',
  verified_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  source_url  TEXT,
  business_name TEXT
);

ALTER TABLE email_verifications ADD COLUMN IF NOT EXISTS source_url    TEXT;
ALTER TABLE email_verifications ADD COLUMN IF NOT EXISTS business_name TEXT;

CREATE INDEX IF NOT EXISTS idx_ev_install_id  ON email_verifications (install_id);
CREATE INDEX IF NOT EXISTS idx_ev_email       ON email_verifications (email);
CREATE INDEX IF NOT EXISTS idx_ev_verified_at ON email_verifications (verified_at DESC);
CREATE INDEX IF NOT EXISTS idx_ev_status      ON email_verifications (status);

ALTER TABLE email_verifications ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION increment_topup_credits(
  p_install_id TEXT,
  p_amount     INT
) RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  UPDATE referral_users
     SET zb_topup_credits = COALESCE(zb_topup_credits, 0) + p_amount
   WHERE install_id = p_install_id;
END;
$$;
```

---

## PASUL 6 — Stripe Webhook (adaugă evenimentul nou)

În Stripe Dashboard → Webhooks → endpoint-ul tău existent → **Add events**:
- Asigură-te că `checkout.session.completed` este deja în listă (există)
- Nimic altceva de adăugat — webhook-ul detectează automat dacă e topup sau subscripție

---

## PASUL 7 — Widget UI în Extension

Adaugă în HTML-ul tău (ex. `pages/dashboard.html`):

```html
<div class="email-verification-widget">
  <h3>Email Verification</h3>

  <div class="verif-usage">
    <div class="verif-row">
      <span>Verificări lunare folosite</span>
      <span id="verif-count">0 / 250</span>
    </div>
    <progress id="verif-progress" value="0" max="250"></progress>
  </div>

  <div id="verif-topup-row" style="display:none" class="verif-topup">
    <span>Credite extra disponibile</span>
    <span id="verif-topup-credits">0</span>
  </div>

  <button id="topup-btn">+500 Verificări pentru $5.99</button>
  <button id="export-btn">Export CSV</button>
</div>

<script>
document.addEventListener('DOMContentLoaded', async function() {
  // Actualizează UI cu usage curent
  var usage = await window.Verifier.checkUsage()
  document.getElementById('verif-count').textContent =
    usage.used + ' / ' + usage.limit
  document.getElementById('verif-progress').value = usage.used
  document.getElementById('verif-progress').max   = usage.limit

  if (usage.topup_credits > 0) {
    document.getElementById('verif-topup-row').style.display = 'flex'
    document.getElementById('verif-topup-credits').textContent = usage.topup_credits
  }

  // Alerte la 80%, 90%, 95%
  var pct = usage.limit > 0 ? (usage.used / usage.limit) * 100 : 0
  if (pct >= 95) alert('Atenție: ai folosit ' + Math.round(pct) + '% din verificările lunare!')
  else if (pct >= 90) console.warn('Verificări: ' + Math.round(pct) + '% folosite')

  // Butoane
  document.getElementById('topup-btn').addEventListener('click', function() {
    window.Verifier.startTopup()
  })
  document.getElementById('export-btn').addEventListener('click', function() {
    window.Verifier.exportCSV()
  })
})
</script>
```

---

## Rezumat — Ce face fiecare fișier

| Fișier | Ce face |
|--------|---------|
| `supabase/functions/verify-email/index.ts` | Verificare email via ZeroBounce API; credit system lunar + topup |
| `supabase/functions/create-topup-session/index.ts` | Creează Stripe Checkout one-time pentru +500 credite |
| `supabase/functions/stripe-webhook/index.ts` | Detectează topup vs subscripție; adaugă creditele în DB |
| `supabase/functions/export-verifications/index.ts` | Exportă istoricul ZeroBounce ca CSV: `email,status,reason,source,verified_at,source_url,business_name` |
| `utils/verifier.js` | Client JS: verifyAll, checkUsage, startTopup, exportCSV |
| `utils/config.js` | URLs pentru toate funcțiile noi |
| `supabase/schema.sql` | Migration: coloana zb_topup_credits + tabel email_verifications |

---

## Cum funcționează credit system-ul

```
Free plan:    50 verificări/lună
Paid plan:   250 verificări/lună

Când limita lunară e atinsă:
  → dacă există zb_topup_credits, se consumă din ele
  → dacă nu, returnează 429 (monthly_limit_reached)

Top-up:      +500 credite, $5.99 one-time (nu expiră, nu se resetează lunar)
```
