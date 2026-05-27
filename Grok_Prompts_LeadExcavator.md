# GROK PROMPTS — Lead Excavator Chrome Extension
---

## PROMPT 1 — Product Research: Ce pot îmbunătăți, modifica, adăuga, simplifica

```
Ești un expert senior în product management și UX pentru tool-uri SaaS și extensii Chrome destinate lead generation-ului.

Îți voi descrie în detaliu extensia mea Chrome numită Lead Excavator. Vreau să îmi dai o analiză completă și brutală despre tot ce pot îmbunătăți, modifica, adăuga sau simplifica. Fii specific — nu generalități. Vorbește despre funcționalități concrete, fluxuri de utilizator concrete, probleme concrete.

---

**CE FACE EXTENSIA (context complet):**

Lead Excavator este un side panel Chrome (Manifest V3) care extrage emailuri, numere de telefon și link-uri de social media din orice website, din liste CSV de URL-uri, și din listinguri Google Maps. Contactele extrase sunt stocate local, pot fi verificate (MX lookup), deduplicate, taguite, notate și exportate în CSV sau Google Sheets.

**PLANURI:**
- Free: 10 extrageri/lună, 3 CSV uploaduri/lună, max 10 rânduri/CSV, 7 zile history, fără verificare email
- Unlimited ($9.99/lună via Stripe): extrageri nelimitate, CSV nelimitat, 90 zile history, 500 verificări email/lună
- Sistem de referral: 14 zile gratuite Unlimited pentru fiecare prieten care se abonează (stackable)

**AUTENTIFICARE:**
- Fără cont clasic. Identificare prin install ID (UUID persistent în chrome.storage.local) + email opțional (Google sau manual)
- La prima deschidere: overlay de captare email (obligatoriu) → onboarding 3 pași → meniu principal

**ECRANE (side panel):**
1. Main Menu: 3 carduri (Scan Page, Upload CSV, Google Maps) + History + Settings + zonă monetizare (referral stats, upgrade card, bonusuri)
2. Scan Page: extrage contacte din tab-ul activ. Progres animat → carduri cu emailuri (tip: Personal/Generic/Role-based), telefoane, social links. Feedback per contact (replied/bounced/sent). Selectare → Download sau Verify.
3. Upload CSV: drag & drop CSV cu URL-uri → scanare bulk (1 URL pe rând, delay random 1.5–4s, crash recovery, export parțial). Status per URL în timp real.
4. Google Maps: detecție dacă e pe Maps sau search → Phase 1 scroll automat să încarce toate listingurile → Phase 2 click pe fiecare, extrage nume/telefon/website → extrage emailuri din fiecare website. Abort button.
5. History: toate sesiunile anterioare cu search, select, delete, download.
6. Export Modal: CSV local sau Google Sheets (nou sau existent, append fără a șterge date).
7. Lead Tags & Notes: slide-up panel per contact — taguri preset + custom (max 28 chars), note (max 1000 chars).
8. Settings (tab separat): temă dark/light, blacklist domenii, conexiune Google Sheets, management abonament.

**EXTRACTION ENGINE (14 scannere pe fiecare pagină):**
1. Plain text walker (evită scripturi, hidden elements)
2. Mailto links
3. Text obfuscat ([at], (at), [dot])
4. Atribute HTML (data-*, aria-label, title, itemprop)
5. Comentarii HTML
6. Scripturi inline
7. Cloudflare email protection (XOR decode)
8. CSS obfuscation (direction:rtl, unicode-bidi)
9. SVG text
10. PDF-uri linkate (fetch + regex)
11. OCR imagini (Tesseract.js, min 80x20px)
12. Social links (40+ platforme)
13. iFrame-uri same-origin
14. Secțiuni structurate (footer, #contact, address, schema.org)

Multi-page detection: verifică automat /contact, /about, /team, /reach-us etc.
Deduplicare: cross-session și intra-scan. Phone canonicalizare (+40 format).

**BACKEND:**
- Supabase (PostgreSQL + Edge Functions Deno)
- Stripe Checkout, webhooks, cancel_at_period_end
- CMS editabil (text UI din Supabase)
- Admin panel standalone (grant/revoke acces, audit log, CMS editor, user lookup)

**STORAGE LOCAL (chrome.storage.local):**
le_install_id, le_plan, le_history (max 500 sesiuni), le_csv_uploads, le_bulk_interrupted (crash recovery), le_verif_used, le_blacklist, le_cms_cache, le_ref_stats_cache etc.

---

**CE VREAU DE LA TINE:**

Analizează tot ce ți-am descris și răspunde la fiecare din următoarele capitole, cu bullets specifice și acționabile:

1. **UX & Flow Problems** — Ce e confuz, greoi sau ineficient pentru utilizator? Ce pași pot fi eliminați sau comprimați?

2. **Features Lipsă (High Impact)** — Ce funcționalități ar trebui să existe și nu există? Prioritizează după impact comercial.

3. **Features de Simplificat sau Eliminat** — Ce există acum care complică produsul fără să aducă valoare reală?

4. **Monetizare & Planuri** — Ce e greșit sau suboptimal la structura actuală de prețuri și limite? Ce ar converti mai bine?

5. **Retention & Engagement** — Ce lipsește pentru ca utilizatorii să revină zilnic și să nu churne?

6. **Diferențiere Competitivă** — Față de Hunter.io, Snov.io, Apollo, GetProspect, Phantombuster — ce are extensia mea unic și ce îi lipsește?

7. **Scalabilitate Tehnică** — Ce ar ceda la volum mare de utilizatori? Ce e fragil?

8. **Quick Wins (sub 2 zile implementare)** — Top 5 lucruri pe care le pot face imediat care ar crește conversia sau retenția.

Fii brutal de sincer. Vreau să știu ce e rupt, nu ce e bine.
```

---

## PROMPT 2 — Super Ofertă (Alex Hormozi Style)

```
Ești Alex Hormozi. Gândești în termeni de value stacks, dream outcomes, perceived value și irresistible offers. Nu faci oferte mediocre — faci oferte la care e stupid să spui nu.

Îți descriu produsul meu. Vreau să construiești împreună cu mine cea mai bună ofertă posibilă pentru extensia mea Chrome de lead generation, de la zero.

---

**PRODUSUL:**

Lead Excavator — extensie Chrome care extrage emailuri, telefoane și social links din orice website, liste CSV de URL-uri și Google Maps. Include verificare email, deduplicare, export CSV/Google Sheets, tags, notes. Side panel în browser, fără cont clasic.

**PLANUL ACTUAL:**
- Free: 10 extrageri/lună, 3 CSV, 10 rânduri/CSV, 7 zile history
- Unlimited: $9.99/lună — totul nelimitat, 500 verificări/lună, 90 zile history
- Referral: 14 zile free Unlimited per prieten abonat

**AVATARUL CLIENTULUI:**
Freelanceri, sales reps, agenții mici de marketing, recrutori, cold outreach specialists, proprietari de business care fac prospecting manual. Oameni care petrec ore întregi căutând contacte pe internet. Durerea lor: timp pierdut, emailuri invalide, liste duplicate, export greoi.

---

**CE VREAU DE LA TINE:**

Construiește o ofertă completă urmând framework-ul lui Alex Hormozi din $100M Offers. Include:

1. **Dream Outcome Statement**
   — Care e transformarea exactă pe care o promitem? Cum arată viața clientului înainte vs după?

2. **Value Stack (Bonus Stack)**
   — Lista completă de bonusuri pe care le pot adăuga la ofertă (digitale, edu, tools, comunitate). Pentru fiecare: nume, ce rezolvă, valoare percepută ($), de ce îl includ.
   — Sugerează minim 6 bonusuri concrete și realiste pe care le pot crea/oferi.

3. **Pricing Architecture**
   — Cum ar trebui să arate structura de prețuri? (Free / Pro / Team / Lifetime etc.)
   — Ce prețuri, ce limite, ce diferențiatori între planuri?
   — Ar trebui să am un plan anual? Un one-time payment? Un lifetime deal?
   — Cum prezint prețul ca să pară mic față de valoarea oferită?

4. **Garantie**
   — Ce garanție ar face oferta irezistibilă? Cum o formulez?

5. **Urgency & Scarcity**
   — Ce mecanisme etice de urgență sau scarcity pot folosi?

6. **Referral Improvement**
   — Cum fac referral-ul mai agresiv și mai viral? Ce schimb la structura actuală (14 zile/abonat)?

7. **Pagina de Vânzare (Structură)**
   — Dă-mi structura completă a paginii de vânzare: headline, subheadline, problem, agitate, solution, value stack, testimoniale (ce tip), pricing, garanție, FAQ, CTA final.

8. **Headline-uri de Testat**
   — Minim 10 headline-uri pentru pagina de vânzare, variante diferite (curiosity, pain, outcome, number-based).

Gândește în termeni de: "Cum fac ca $9.99/lună să pară cea mai ușoară decizie financiară din viața lor?"
```

---

## PROMPT 3 — Strategie de Content (Video + Text, Program Agresiv)

```
Ești un expert în growth marketing și content strategy pentru tool-uri SaaS și extensii Chrome. Ai scalat tool-uri de la 0 la 10,000+ utilizatori doar prin content organic. Știi exact ce funcționează pe TikTok, YouTube Shorts, Instagram Reels, Twitter/X și LinkedIn pentru nișa B2B/prosepecting/lead gen.

Îți descriu produsul meu. Vreau o strategie completă de content, brutală și specifică. Fără sfaturi generice.

---

**PRODUSUL:**

Lead Excavator — extensie Chrome care extrage emailuri, telefoane și social links din orice website, din CSV-uri de URL-uri și din Google Maps. Include verificare email, deduplicare, export CSV/Google Sheets, tags, notes, sistem de referral.

Preț: $9.99/lună. Free plan disponibil.

**AVATARUL:**
- Freelanceri care fac cold outreach
- Sales reps care prospecteaza manual
- Agenții mici de marketing/lead gen
- Proprietari de business (IMM) care caută clienți
- Recrutori
- Oameni care folosesc Google Maps pentru a găsi business-uri locale

**DUREREA LOR:**
- Petrec ore căutând emailuri manual, site cu site
- Cumpără liste de emailuri scumpe și invalide
- Nu știu dacă emailurile sunt reale înainte să trimită
- Exportul în Excel e greoi și manual
- Nu au un sistem — fac totul ad-hoc

**CE FACE EXTENSIA (pentru content):**
- Click pe orice website → extrage instant toate emailurile + telefoane + social links
- Uploadezi un CSV cu 100 de URL-uri → le scanează pe toate automat
- Mergi pe Google Maps → extrage automat toate business-urile din căutare + emailurile lor
- Verifică dacă emailurile sunt reale (MX lookup)
- Export direct în Google Sheets cu 1 click

---

**CE VREAU DE LA TINE:**

1. **Audiențe (Avatare Specifice)**
   — Definește 5 avatare ultra-specifice cu: job title, platforma preferată, ce conținut consumă, ce îi doare cel mai tare, ce îi face să cumpere un tool.

2. **Unghiuri de Content (Angles)**
   — Minim 15 unghiuri distincte din care pot vorbi despre extensie. Nu repeta același unghi cu cuvinte diferite.
   — Exemple de format: educational, shock/reveal, proof, transformation, myth-busting, POV, controversy etc.

3. **Hook-uri (Video & Text)**
   — 20 de hook-uri specifice pentru video (primele 3 secunde)
   — 20 de hook-uri pentru text (tweet, caption, LinkedIn post)
   — Fiecare hook trebuie să fie specific produsului meu, nu generic.

4. **Headlines pentru Articole / Carusel / Thread**
   — 15 headlines pentru posts sau carrusel-uri scrise

5. **CTAs Specifice**
   — 10 CTA-uri diferite (nu "încearcă gratuit") — specifice, cu urgency sau curiosity

6. **Program Agresiv de Postare**
   — Câte video-uri pe zi, pe ce platforme, în ce format
   — Câte posts text pe zi, pe ce platforme
   — Cum refolosesc același conținut pe mai multe platforme (repurposing workflow)
   — Ce să postez în săptămâna 1, săptămâna 2, săptămâna 3, săptămâna 4
   — Când să fac direct offer vs pure value vs proof content

7. **Tipuri de Video care Convertesc pentru Tool-uri Chrome**
   — Ce formate merg cel mai bine: tutorial, demo, "watch me", before/after, reacție, POV etc.
   — Structura unui video de 60 secunde care vinde extensia

8. **Greșeli de Evitat**
   — Top 5 greșeli de content pe care le fac tool-urile SaaS mici și care le ucid reach-ul

Vreau un plan pe care îl pot executa singur, agresiv, cu telefon + ecran înregistrat. Fără echipă de producție.
```
