/**
 * Lead Excavator — Outreach Template: Problems
 * utils/outreach/templates/problems.js
 *
 * Pain-point phrases keyed to detector result types.
 * The engine picks from the bucket matching the highest-severity detector hit.
 * Falls back to 'generic' if no matching detector type.
 *
 * Each item:
 *   text     — phrase (supports {{site}})
 *   weight   — pick probability
 *   tones    — [] = all
 *   niches   — [] = all
 */

'use strict';

(function () {

  const PROBLEMS = {

    // ── SEO ───────────────────────────────────────────────────
    'missing-meta-description': [
      { text: "The page is missing a meta description, which means Google writes its own — and that usually hurts click-through rates.", weight: 4, tones: [], niches: [] },
      { text: "There's no meta description set, so search engines are generating one automatically. That's a lost opportunity.", weight: 3, tones: [], niches: [] },
      { text: "Missing meta description — small fix, meaningful SEO impact.", weight: 4, tones: ['direct'], niches: [] },
    ],
    'missing-title-tag': [
      { text: "The page title tag is missing — this is one of the most weighted on-page SEO signals.", weight: 4, tones: [], niches: [] },
      { text: "No title tag detected, which tends to tank search ranking for that page.", weight: 3, tones: [], niches: [] },
    ],
    'duplicate-title': [
      { text: "Multiple pages appear to share the same title tag — search engines penalise duplicate title tags.", weight: 3, tones: [], niches: [] },
    ],

    // ── UX ────────────────────────────────────────────────────
    'not-mobile-responsive': [
      { text: "The site doesn't appear to be fully responsive on mobile. Over 60% of web traffic is mobile — this likely costs you visitors every day.", weight: 4, tones: [], niches: [] },
      { text: "Mobile responsiveness looks off. Most visitors will be on phones, and a broken mobile experience means lost leads.", weight: 4, tones: [], niches: [] },
      { text: "Not fully mobile-optimised — that's a direct conversion leak.", weight: 4, tones: ['direct'], niches: [] },
    ],

    // ── Conversion ────────────────────────────────────────────
    'no-cta-detected': [
      { text: "There's no clear call-to-action visible on the page — visitors don't know what step to take next.", weight: 4, tones: [], niches: [] },
      { text: "The page is missing a prominent CTA. Without a next step, most visitors will just leave.", weight: 4, tones: [], niches: [] },
      { text: "No CTA found — visitors have nowhere to convert.", weight: 4, tones: ['direct'], niches: [] },
    ],
    'too-many-ctas': [
      { text: "The page has a lot of competing CTAs. Too many choices cause decision paralysis — conversions typically drop when there's no clear primary action.", weight: 3, tones: [], niches: [] },
      { text: "Multiple CTAs are competing for attention. Focusing on one primary action usually lifts conversion rates.", weight: 3, tones: [], niches: [] },
    ],

    // ── Trust ─────────────────────────────────────────────────
    'no-https': [
      { text: "The site is still on HTTP rather than HTTPS — browsers flag it as 'Not Secure', which erodes trust instantly.", weight: 4, tones: [], niches: [] },
      { text: "No SSL certificate detected. Visitors see a 'Not Secure' warning, which tends to kill conversions especially on checkout pages.", weight: 4, tones: [], niches: [] },
      { text: "HTTP, not HTTPS — browsers are actively warning visitors away.", weight: 5, tones: ['direct'], niches: [] },
    ],

    // ── Performance ───────────────────────────────────────────
    'heavy-page': [
      { text: "The page is quite heavy — slow load times directly correlate with higher bounce rates. A one-second delay reduces conversions by ~7%.", weight: 4, tones: [], niches: [] },
      { text: "Page load appears slow. Performance issues are often invisible to site owners but very visible to visitors.", weight: 3, tones: [], niches: [] },
      { text: "Heavy page — slow load, higher bounce, lower ranking.", weight: 4, tones: ['direct'], niches: [] },
    ],

    // ── Social ────────────────────────────────────────────────
    'no-social-presence': [
      { text: "There are no social media links visible — this can reduce perceived credibility for first-time visitors.", weight: 3, tones: [], niches: [] },
      { text: "No social links found, which makes it harder for visitors to verify your brand before making a decision.", weight: 3, tones: [], niches: [] },
    ],

    // ── Technical ─────────────────────────────────────────────
    'no-schema-markup': [
      { text: "The site is missing schema markup (structured data), which means it's not eligible for rich results in Google search — a free visibility upgrade being left on the table.", weight: 3, tones: [], niches: [] },
      { text: "No schema markup detected. Adding it is a quick win that makes Google display your content more prominently.", weight: 3, tones: [], niches: [] },
    ],

    // ── Aliased detector types (direct bucket access) ─────────
    'missing-viewport': [
      { text: "There's no viewport meta tag — mobile browsers won't scale the layout correctly, which usually breaks the experience on phones.", weight: 4, tones: [], niches: [] },
      { text: "Missing viewport configuration. On mobile, the page likely renders at desktop width and forces awkward zooming.", weight: 3, tones: [], niches: [] },
    ],
    'sparse-social-presence': [
      { text: "Social links are sparse — visitors who want to verify the brand elsewhere may not find enough proof points.", weight: 3, tones: [], niches: [] },
      { text: "Only one social channel is linked. Most buyers expect to see activity across at least two platforms.", weight: 3, tones: [], niches: [] },
    ],
    'no-trust-signals': [
      { text: "Trust signals are thin — no privacy policy or visible badges. First-time visitors may hesitate before converting.", weight: 3, tones: [], niches: [] },
      { text: "Missing standard trust elements (privacy policy, security cues). That friction shows up before anyone fills a form.", weight: 3, tones: [], niches: [] },
    ],

    // ── Generic fallback ─────────────────────────────────────
    generic: [
      { text: "I noticed a few areas where the site could be performing better — specifically around conversion and visibility.", weight: 3, tones: [], niches: [] },
      { text: "There are one or two technical gaps on the site that are likely costing you traffic and leads.", weight: 3, tones: [], niches: [] },
      { text: "A quick audit flagged something that's worth fixing — it won't take long but should make a real difference.", weight: 3, tones: [], niches: [] },
      { text: "The site is solid overall, but there's one specific gap that's probably costing you conversions.", weight: 3, tones: [], niches: [] },
      { text: "There's a quick win here — something fixable in an afternoon that should meaningfully improve results.", weight: 3, tones: [], niches: [] },
    ],
  };

  if (typeof window !== 'undefined') {
    window.Outreach = window.Outreach || {};
    window.Outreach.Templates = window.Outreach.Templates || {};
    window.Outreach.Templates.Problems = PROBLEMS;
  }

})();

// ─── Persona-native additions (appended below existing PROBLEMS object) ───────
// These are injected at runtime by the template engine via a secondary merge.
// Stored here as a flat export for easy maintenance.

if (typeof window !== 'undefined') {
  window.Outreach = window.Outreach || {};
  window.Outreach.Templates = window.Outreach.Templates || {};

  const _extra = {
    'not-mobile-responsive': [
      { text: "Mobile layout is broken. Over 60% of traffic is on phones — this is a direct revenue leak.", weight: 5, tones: ['blunt'], niches: [] },
      { text: "was poking around on mobile and it's a bit of a mess, honestly — layout breaks pretty visibly.", weight: 4, tones: ['founder'], niches: [] },
      { text: "The site isn't fully responsive on mobile. Given that most visitors will arrive on a phone, this is likely costing you leads every day.", weight: 4, tones: ['consultant-lite'], niches: [] },
      { text: "The mobile experience is a bit off — layout breaks in a few places. Most people are browsing on their phones so it's worth knowing.", weight: 4, tones: ['conversational'], niches: [] },
      { text: "Mobile: broken.",                                                                            weight: 5, tones: ['minimal'], niches: [] },
      { text: "Mobile responsiveness is compromised — the layout breaks on small viewports, creating friction in the conversion path.",  weight: 4, tones: ['operator'], niches: [] },
      { text: "The mobile experience is broken in a few spots. Given that most of your traffic is likely mobile, this is probably your highest-impact fix right now.", weight: 4, tones: ['sdr'], niches: [] },
      { text: "The mobile layout breaks a bit — not terrible, but noticeable. Most people will be visiting on their phones, so it's worth sorting.", weight: 4, tones: ['freelancer'], niches: [] },
      { text: "I kept wondering how the site looks on mobile — and when I checked, the layout breaks noticeably on smaller screens.", weight: 4, tones: ['curious'], niches: [] },
      { text: "The mobile layout is a little off in a few places. It's probably not urgent, but since most visitors will be on phones it might be worth a look.", weight: 4, tones: ['low-pressure'], niches: [] },
    ],
    'no-cta-detected': [
      { text: "No CTA on the page. Visitors have nowhere to go.",                                          weight: 5, tones: ['blunt'], niches: [] },
      { text: "there's no real call to action on the page — visitors just kind of... leave.",              weight: 4, tones: ['founder'], niches: [] },
      { text: "The page is missing a clear call-to-action. Without a next step, most visitors will leave without converting — it's one of the highest-impact fixes available.", weight: 4, tones: ['consultant-lite'], niches: [] },
      { text: "There's no obvious next step on the page — no button, no form, no clear direction. Most people will just leave if they don't know what to do next.", weight: 4, tones: ['conversational'], niches: [] },
      { text: "No CTA. Visitors bounce.",                                                                  weight: 5, tones: ['minimal'], niches: [] },
      { text: "No primary CTA detected — the conversion path has no exit point. Visitors have no defined next action.",                weight: 4, tones: ['operator'], niches: [] },
      { text: "There's no clear CTA on the page — no obvious next step for visitors. That's a conversion problem that's happening right now, every day.", weight: 4, tones: ['sdr'], niches: [] },
      { text: "I noticed there's no real call to action on the page — nothing telling visitors what to do next. That's usually why people leave without getting in touch.", weight: 4, tones: ['freelancer'], niches: [] },
      { text: "I kept looking for a next step on the page and couldn't find one — no button, no form, nothing clear pointing visitors forward.", weight: 4, tones: ['curious'], niches: [] },
      { text: "There's no clear next step on the page — visitors aren't sure what to do. It's a small thing but it might explain why people don't always reach out.", weight: 4, tones: ['low-pressure'], niches: [] },
    ],
    'missing-meta-description': [
      { text: "No meta description. Google writes its own — usually badly.",                               weight: 5, tones: ['blunt'], niches: [] },
      { text: "meta description is missing — Google's making one up for you, which is rarely great.",      weight: 4, tones: ['founder'], niches: [] },
      { text: "The page is missing a meta description, which means search engines are generating one automatically. That's a lost opportunity to control first impressions in search results.", weight: 4, tones: ['consultant-lite'], niches: [] },
      { text: "There's no meta description set, so Google just writes one automatically — and it usually ends up being a random snippet that doesn't do you any favours.", weight: 4, tones: ['conversational'], niches: [] },
      { text: "Missing meta description.",                                                                  weight: 5, tones: ['minimal'], niches: [] },
      { text: "Meta description absent — search engines are generating fallback snippets, which reduces click-through rate.",           weight: 4, tones: ['operator'], niches: [] },
      { text: "There's no meta description on the page — which means you're letting Google write your first impression in search results. That's a quick fix with a direct impact on click-through.", weight: 4, tones: ['sdr'], niches: [] },
      { text: "The page is missing a meta description — Google just picks a random bit of text instead. It's a quick thing to add and makes your search listing look a lot more intentional.", weight: 4, tones: ['freelancer'], niches: [] },
      { text: "I noticed there's no meta description — which made me wonder what Google is showing for this page in search results.", weight: 4, tones: ['curious'], niches: [] },
      { text: "The page is missing a meta description — it's a small thing but it does affect how the site appears in search results.", weight: 4, tones: ['low-pressure'], niches: [] },
    ],
    'no-https': [
      { text: "Site is HTTP. Browsers are actively warning visitors away.",                                weight: 5, tones: ['blunt'], niches: [] },
      { text: "no SSL — browsers are showing a 'Not Secure' warning to every visitor. that's killing trust before they even read a word.", weight: 4, tones: ['founder'], niches: [] },
      { text: "The site is running on HTTP rather than HTTPS. Browsers display a 'Not Secure' warning, which erodes trust at the first point of contact — especially critical before any transaction.", weight: 4, tones: ['consultant-lite'], niches: [] },
      { text: "The site doesn't have an SSL certificate, so visitors are seeing a 'Not Secure' warning in their browser. That's a trust killer before they've even read a word.", weight: 4, tones: ['conversational'], niches: [] },
      { text: "No SSL. 'Not Secure' warning visible.",                                                     weight: 5, tones: ['minimal'], niches: [] },
      { text: "No SSL certificate — HTTP connection flagged as insecure by all major browsers. Direct trust and conversion impact.", weight: 4, tones: ['operator'], niches: [] },
      { text: "The site has no SSL — visitors are seeing a 'Not Secure' warning before they read a single word. That's a trust problem that's costing you every single day.", weight: 4, tones: ['sdr'], niches: [] },
      { text: "The site doesn't have an SSL certificate, so it's showing as 'Not Secure' in the browser. It's one of those things that makes people immediately hesitant.", weight: 4, tones: ['freelancer'], niches: [] },
      { text: "I noticed the site is still on HTTP — which means visitors are getting a 'Not Secure' warning. I wondered how many people that's turning away.", weight: 4, tones: ['curious'], niches: [] },
      { text: "The site is showing as 'Not Secure' in the browser — it's just missing an SSL certificate, which is a straightforward thing to add.", weight: 4, tones: ['low-pressure'], niches: [] },
    ],
    'heavy-page': [
      { text: "Page loads slowly. That's a bounce rate problem.",                                          weight: 5, tones: ['blunt'], niches: [] },
      { text: "the page is pretty slow to load — and slow pages just bleed visitors.",                    weight: 4, tones: ['founder'], niches: [] },
      { text: "The page load time is above the threshold where performance meaningfully impacts conversion. A one-second delay typically reduces conversions by around 7%.", weight: 4, tones: ['consultant-lite'], niches: [] },
      { text: "The site takes a while to load. Most people won't wait — they'll just go back and click the next result instead.", weight: 4, tones: ['conversational'], niches: [] },
      { text: "Slow load. High bounce.",                                                                   weight: 5, tones: ['minimal'], niches: [] },
      { text: "Page weight exceeds performance thresholds — load latency is creating friction at the top of the funnel.", weight: 4, tones: ['operator'], niches: [] },
      { text: "The site loads slowly — and slow sites lose visitors before they've seen a single word of your content. That's a conversion leak happening right now.", weight: 4, tones: ['sdr'], niches: [] },
      { text: "The page takes a while to load — most people bounce pretty quickly if a site is slow. It's worth checking what's causing it.", weight: 4, tones: ['freelancer'], niches: [] },
      { text: "The page felt slow to load — which made me wonder what the bounce rate looks like for first-time visitors.", weight: 4, tones: ['curious'], niches: [] },
      { text: "The site is a bit slow to load. It might not be causing a major problem, but slow pages do tend to lose some visitors.", weight: 4, tones: ['low-pressure'], niches: [] },
    ],
    generic: [
      { text: "There's one specific issue. Worth addressing.",                                             weight: 4, tones: ['blunt'], niches: [] },
      { text: "one thing came up that I figured was worth flagging — it's the kind of thing that quietly costs you visitors.", weight: 4, tones: ['founder'], niches: [] },
      { text: "The site is performing well in several areas, but one specific gap is likely limiting your results in a measurable way.", weight: 4, tones: ['consultant-lite'], niches: [] },
      { text: "There's one thing that kept coming up as I was going through the site — nothing catastrophic, just something that's worth knowing about.", weight: 4, tones: ['conversational'], niches: [] },
      { text: "One issue. Fixable.",                                                                       weight: 4, tones: ['minimal'], niches: [] },
      { text: "The audit flagged one gap in the conversion flow — specific and addressable.",               weight: 4, tones: ['operator'], niches: [] },
      { text: "There's one specific thing on the site that I think is working against you — and it's fixable.", weight: 4, tones: ['sdr'], niches: [] },
      { text: "There's one thing that stood out — not huge, but the kind of thing that's probably costing you some leads.", weight: 4, tones: ['freelancer'], niches: [] },
      { text: "One thing kept coming up as I was looking through the site — I'm not entirely sure of the context, but it seemed worth asking about.", weight: 4, tones: ['curious'], niches: [] },
      { text: "There's one small thing that came up — probably not a big deal, but might be worth knowing about.", weight: 4, tones: ['low-pressure'], niches: [] },
    ],
  };

  // Merge persona-native entries into the existing PROBLEMS pools
  const _P = window.Outreach.Templates.Problems;
  if (_P) {
    for (const [key, items] of Object.entries(_extra)) {
      if (_P[key]) {
        _P[key] = _P[key].concat(items);
      } else {
        _P[key] = items;
      }
    }
  }
}
