# CLAUDE PROMPTS — Lead Excavator
> Prompturi directive. Claude are acces la folder și cunoaște produsul complet. Copy-paste și gata.

---

## PROMPT A — Free Plan & Upgrade Experience

Citește codul extensiei și identifică toate limitele planului Free și toate momentele de upgrade din produs. Rescrie limitele Free astfel: noile limite trebuie să lase utilizatorul să atingă primul "aha moment" — să extragă cel puțin un set complet de contacte dintr-un site real — înainte să lovească peretele. Prezintă un tabel cu limitele vechi vs noi și justificarea fiecăreia prin impactul direct pe retention (utilizatorul care simte valoarea înainte de limită are șanse de 3x mai mari să upgradeze). Rescrie copy-ul exact pentru: bara de cotă CSV, rândul de verificare email din Scan Page, cardul Unlimited din Main Menu. Fiecare text trebuie să comunice ce pierde utilizatorul concret dacă nu upgradează — nu ce câștigă abstract. Adaugă 2 momente noi de upgrade trigger: unul imediat după primul scan reușit (când utilizatorul e la peak de entuziasm), unul când utilizatorul încearcă să acceseze History mai vechi de 7 zile. Scrie copy-ul exact pentru ambele. Salvează tot în `/Users/lovinemanuel/Desktop/Lead Excavator/output_A_free_plan.md` și confirmă cu link.

---

## PROMPT B — First Launch & Onboarding

Citește codul fluxului de primă lansare. Implementează varianta non-blocantă a overlay-ului de captare email: utilizatorul vede overlay-ul, dar poate da dismiss și folosi extensia o dată înainte ca overlay-ul să reapară. La a doua deschidere overlay-ul devine blocant. Această abordare crește rata de captare email pentru că utilizatorul a văzut deja valoarea. Scrie copy-ul exact pentru overlay: titlul trebuie să promită primul rezultat concret în 60 de secunde, subtextul explică de ce emailul e necesar (crash recovery, sincronizare history), placeholder-ul câmpului e specific ("email@agentia.ro"), CTA-ul e orientat pe acțiune imediată, mesajul sub buton elimină obiecția de spam. Rescrie cei 3 pași de onboarding astfel: pasul 1 arată utilizatorul cum să facă primul scan în 10 secunde (nu explică — demonstrează), pasul 2 arată valoarea History și Tags ca sistem personal care devine mai valoros cu timpul (stickiness), pasul 3 arată exportul în Google Sheets ca legătură cu workflow-ul existent al utilizatorului. Fiecare pas are titlu, descriere de maxim 2 propoziții și CTA. Salvează tot în `/Users/lovinemanuel/Desktop/Lead Excavator/output_B_onboarding.md` și confirmă cu link.

---

## PROMPT C — Toast Notifications & Value Communication

Citește codul cardurilor din Main Menu și al notificărilor din extensie. Rescrie cardul Unlimited și Premium Status Card cu limbaj care arată transformarea de workflow, nu features: în loc de "500 verificări/lună" scrie ce înseamnă asta în timp economisit și emailuri valide trimise. Proiectează toast notifications pentru 3 momente — fiecare toast trebuie să creeze un micro-moment de victorie care face utilizatorul să vrea să revină a doua zi. Toast 1 după Scan Page: arată numărul de contacte găsite și estimează timpul economisit față de căutare manuală ("ai găsit 23 contacte în 14 secunde — manual ar fi durat ~2 ore"). Toast 2 după CSV bulk finalizat: arată amploarea muncii automatizate și sugerează pasul următor logic (verificarea sau exportul). Toast 3 după Google Maps finalizat: arată câte business-uri au acum un email valid și sugerează să le adauge în Google Sheets. Pentru utilizatorul Free fiecare toast include o singură linie care arată ce ar fi găsit în plus cu Unlimited, fără să întrerupă celebrarea. Rescrie mesajul de verificare email ca "Lead Intelligence" — un avantaj competitiv, nu o funcție. Salvează tot în `/Users/lovinemanuel/Desktop/Lead Excavator/output_C_toasts.md` și confirmă cu link.

---

## PROMPT D — Google Maps UX

Citește codul fluxului Google Maps (cele 3 faze + abort). Scrie mesajele de status exacte pentru fiecare tranziție: începutul Phase 1 cu numărul estimat de listinguri, progresul Phase 1 (X din Y listinguri încărcate), tranziția spre Phase 2 cu un mesaj care creează anticipație, progresul Phase 2 (X business-uri procesate, Y cu website găsit), tranziția spre Phase 3 cu numărul de website-uri care vor fi scanate, progresul Phase 3 în timp real (X emailuri găsite până acum). Fiecare mesaj trebuie să facă așteptarea activă — utilizatorul simte că se întâmplă ceva valoros, nu că extensia a înghețat. Scrie mesajele exacte pentru 4 scenarii de eroare: website inaccesibil (skip automat + log), Google blochează scroll-ul (retry cu delay + mesaj calm), Phase 3 eșuează parțial (salvează ce s-a găsit + explică), timeout general (export parțial disponibil). Rescrie experiența butonului Abort: când utilizatorul apasă Abort, afișează imediat câte contacte au fost găsite până acum și oferă două opțiuni clare — salvează progresul parțial sau anulează tot. Scrie copy-ul exact pentru ambele opțiuni. Adaugă 3 fix-uri tehnice de stabilitate: retry automat de 2 ori pe Phase 3 failures, timeout per website de 8 secunde cu skip și log, detecție captcha Google cu mesaj clar pentru utilizator. Salvează tot în `/Users/lovinemanuel/Desktop/Lead Excavator/output_D_gmaps_ux.md` și confirmă cu link.

---

## PROMPT E — UX Polish & Design System

Citește codul tuturor ecranelor extensiei. Creează un tabel cu toate problemele de UX identificate: ecran, problema exactă (cu referință la elementul din cod), soluția specifică, impactul pe retention (High/Medium/Low) — prioritizează după impact pe retention, nu după ușurință de implementare. Rezolvă în mod special aceste 4 probleme: Settings în tab separat rupe contextul utilizatorului și creează abandon — propune o soluție care păstrează utilizatorul în side panel; panelul Tags & Notes e invizibil pentru utilizatorii noi — propune un sistem de discoverability progresiv care apare natural după primul scan; banner-ul de resume pentru CSV-uri întrerupte trebuie să creeze urgență pozitivă, nu anxietate; bottom action bar-ul inconsistent între ecrane creează confuzie de navigare. Definește un design system pentru Lead Excavator cu: specificațiile exacte pentru top bar standard (elemente, înălțime, comportament), bottom action bar standard (număr maxim de acțiuni, ierarhie vizuală), card de contact standard (ce afișează, ce ascunde, cum se expandează), modal standard (header, body, footer, overlay). Toate deciziile de design trebuie să favorizeze acțiunile care cresc stickiness (Tags, Notes, Export, Verify). Salvează tot în `/Users/lovinemanuel/Desktop/Lead Excavator/output_E_ux_polish.md` și confirmă cu link.

---

## PROMPT F — Referral & Retention

Citește codul sistemului de referral și al History-ului. Rescrie modalul Invite & Earn cu un titlu care comunică câștigul în zile gratuite deja acumulate (dacă există) și scrie 3 template-uri gata de copiat: unul pentru WhatsApp în 3 propoziții maxim, unul pentru email cu subiect și body complet, unul pentru LinkedIn cu hook specific nișei de prospecting. Fiecare template menționează că extensia e gratuită de încercat — reduce fricțiunea de trimitere. Proiectează 3 mecanisme de retention care folosesc exclusiv ce există deja în produs. Mecanismul 1: după 3 zile de inactivitate, la redeschiderea extensiei afișează un card în Main Menu cu ultimele contacte taguite sau cu feedback pending — reamintește utilizatorul că are muncă neterminată în extensie. Mecanismul 2: după fiecare export CSV sau Sheets, afișează un mesaj care sugerează să adauge feedback pe contactele exportate când răspunsurile vin înapoi — creează un loop de întoarcere. Mecanismul 3: când utilizatorul ajunge la 50 de contacte în History total, afișează un milestone card în Main Menu care arată statistici personale (total contacte, rata de verificare, cel mai scanat domeniu) — face History-ul valoros ca "baza de date personală" și crește costul de abandon. Scrie copy-ul exact pentru fiecare mecanism. Salvează tot în `/Users/lovinemanuel/Desktop/Lead Excavator/output_F_referral.md` și confirmă cu link.

---

## PROMPT G — Export Enhancements

Citește codul Export Modal-ului. Adaugă specificația completă pentru opțiunea "Export as Warm Leads": CSV-ul include în ordine — email, emailType, phone, socialLinks, feedbackStatus, tags (separate prin pipe dacă sunt multiple), notes, sourceUrl, scanDate. Contactele fără tags sau notes exportă câmpurile goale (nu sunt excluse). Butonul se numește "Export Warm Leads" și apare ca opțiune secundară sub exportul standard, cu descrierea "Include feedback, tags și notițe". Această opțiune e disponibilă doar dacă cel puțin un contact din selecție are feedbackStatus, tag sau note — altfel e gri cu tooltip "Adaugă feedback sau tags pe contacte mai întâi". Adaugă 3 îmbunătățiri care cresc stickiness prin export: naming automat al fișierului CSV cu formatul `leadexcavator_[domeniu-sursa]_[data].csv` (utilizatorul găsește fișierele ușor și asociază valoarea cu extensia), filtrare pre-export după emailType sau feedbackStatus (utilizatorul exportă liste curate direct, nu în Excel), coloana `sourceUrl` în CSV pentru compatibilitate cu Lemlist și Instantly (extensia devine parte din workflow-ul de outreach, nu doar un tool de extragere). Salvează tot în `/Users/lovinemanuel/Desktop/Lead Excavator/output_G_export.md` și confirmă cu link.

---

## PROMPT H — Dream Outcome & Value Stack (Hormozi)

Scrie 3 variante de Dream Outcome Statement pentru Lead Excavator — fiecare într-o singură frază, cu contrast înainte/după explicit, specifică pentru avatarul principal (freelancer cold outreach sau sales rep). Selectează varianta cea mai puternică și justifică în 2 propoziții de ce bate celelalte două. Construiește Value Stack-ul complet cu fiecare funcționalitate transformată în outcome cu valoare percepută în dolari pe lună: cele 14 scannere ca "Contact Discovery Engine" (comparație cu un VA la $15/oră × 20 ore/lună = $300), Cloudflare XOR decode ca acces la contacte pe care niciun alt tool le-ar găsi, OCR pe imagini ca extragere din site-uri care ascund emailurile în poze, PDF extraction ca acces la directoare și cataloage, crash recovery ca zero pierdere de muncă în bulk scans, Google Maps scraper integrat (comparație cu Outscraper sau PhantomBuster la $49+/lună), verificare MX ca eliminare bounce-uri înainte de trimitere (comparație cu NeverBounce la $0.008/email × 1000 emailuri = $8 minim), deduplicare cross-session ca liste curate fără muncă manuală, export Google Sheets one-click ca integrare directă în workflow, tags & notes ca CRM lightweight fără abonament separat (comparație cu Notion sau Airtable), feedback status ca tracking outreach în același loc cu extragerea, sistemul de referral ca reducere costului lunar la $0 după 3 prieteni. Totalul trebuie să depășească $500/lună valoare percepută. Salvează tot în `/Users/lovinemanuel/Desktop/Lead Excavator/output_H_value_stack.md` și confirmă cu link.

---

## PROMPT I — Pricing, Guarantee & Scarcity

Propune arhitectura de prețuri cu 3 planuri: Free (cu limitele redefinite în Prompt A), Unlimited Monthly la $9.99/lună, Unlimited Annual la $79/an (prezentat ca "$6.58/lună — economisești $40.88/an"). Nu adăuga plan team sau agency acum — complică decizia fără trafic suficient. Adaugă un Lifetime Deal la $149 one-time disponibil doar în primele 90 de zile de la lansare sau primele 500 de utilizatori — creează urgență reală și finanțează dezvoltarea. Explică cum prezinți fiecare preț față de alternativele concrete: $9.99/lună vs $49–$149/lună la Hunter/Apollo/Snov, vs $15–30/oră cost VA pentru aceeași muncă, vs 0 bounce rate pe lista de emailuri. Scrie textul exact și complet al garanției: 30 de zile money-back necondiționat, fără întrebări, cu instrucțiuni clare de contact — formularea trebuie să elimine complet riscul perceput și să facă decizia de cumpărare imediată. Propune 4 mecanisme de scarcity și urgency: Lifetime Deal cu contor de locuri rămase vizibil în extensie și pe pagina de vânzare, Price Lock pentru utilizatorii Free care upgradează în primele 48 de ore după ce lovesc o limită (păstrează prețul actual dacă upgradează acum), Referral Leaderboard lunar cu top 3 referrers care primesc un an gratuit, Early Adopter Badge vizibil în extensie pentru primii 1000 de utilizatori Unlimited. Scrie copy-ul exact pentru fiecare mecanism. Salvează tot în `/Users/lovinemanuel/Desktop/Lead Excavator/output_I_pricing.md` și confirmă cu link.

---

## PROMPT J — Sales Page Copy

Scrie copy-ul complet pentru pagina de vânzare a Lead Excavator în ton Hormozi: propoziții scurte, "you" constant, rezultate specifice cu numere, zero fluff. Structura paginii în ordine: Hero (headline + subheadline + CTA primar), Problem/Agitate (durerea în detaliu — fă cititorul să se simtă văzut), Solution Reveal (extensia ca răspuns direct la durere), Value Stack (toate elementele din Prompt H cu valorile în dolari), Social Proof placeholder (ce tip de testimonial funcționează și ce întrebare îi pui utilizatorului ca să îl obții), Pricing (cele 3 planuri cu ancorarea față de alternative), Guarantee (textul exact din Prompt I), FAQ (8 întrebări), CTA final. Scrie copy-ul complet și final pentru Hero, Problem/Agitate, Solution Reveal și Value Stack. Scrie 12 headline-uri de testat cu unghiuri diferite: 3 bazate pe timp economisit cu număr specific, 3 bazate pe durerea listelor invalide, 2 bazate pe comparație cu competitorii, 2 bazate pe identitate (cine ești dacă folosești asta), 2 bazate pe curiozitate. Scrie cele 8 FAQ-uri cu răspunsuri complete care acoperă: legalitate scraping, securitatea datelor (local-first), compatibilitate cu site-uri protejate Cloudflare, ce se întâmplă la anulare, diferența față de Hunter sau Apollo, dacă funcționează pe LinkedIn, cum funcționează referral-ul, ce se întâmplă după cele 30 de zile garanție. Salvează tot în `/Users/lovinemanuel/Desktop/Lead Excavator/output_J_sales_page.md` și confirmă cu link.

---

## ROADMAP

| # | Prompt | Output | Retention impact |
|---|---|---|---|
| 1 | A | Limite noi + copy upgrade | Crește rata de aha moment pre-limită |
| 2 | B | Flow nou + copy onboarding | Reduce time-to-first-value |
| 3 | C | Carduri + 6 toast-uri | Crează micro-momente de victorie |
| 4 | D | UX Maps + quick wins | Reduce abandon în procese lungi |
| 5 | E | Tabel UX + design system | Reduce fricțiunea de navigare |
| 6 | F | Modal referral + retention hooks | Loop de întoarcere în produs |
| 7 | G | Export as Warm Leads | Integrează extensia în workflow |
| 8 | H | Dream Outcome + Value Stack | Fundația ofertei |
| 9 | I | Pricing + Guarantee + Scarcity | Elimină riscul perceput |
| 10 | J | Sales Page Copy complet | Conversie pagina de vânzare |
