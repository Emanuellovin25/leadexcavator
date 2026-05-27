/**
 * Lead Excavator — Outreach Template: Transitions
 * utils/outreach/templates/transitions.js
 */
'use strict';
(function () {
  const TRANSITIONS = [
    // ── Legacy baseTone pools ────────────────────────────────────
    { text: "I work with businesses on exactly this kind of issue.",                              weight: 3, tones: ['professional'], niches: [] },
    { text: "This is something we help businesses fix quickly.",                                  weight: 3, tones: ['professional'], niches: [] },
    { text: "It's a common issue — and a fixable one.",                                          weight: 3, tones: ['professional'], niches: [] },
    { text: "I've helped similar businesses address this, usually with fast results.",            weight: 2, tones: ['professional'], niches: [] },
    { text: "This kind of thing is actually pretty quick to sort out.",                          weight: 3, tones: ['casual'],       niches: [] },
    { text: "Good news — it's fixable. And faster than you'd think.",                            weight: 3, tones: ['casual'],       niches: [] },
    { text: "Happens a lot, and the fix is usually straightforward.",                            weight: 3, tones: ['casual'],       niches: [] },
    { text: "I can help fix this.",                                                              weight: 4, tones: ['direct'],       niches: [] },
    { text: "We solve this for businesses like yours.",                                          weight: 4, tones: ['direct'],       niches: [] },
    { text: "This is fixable — fast.",                                                           weight: 4, tones: ['direct'],       niches: [] },
    { text: "The great news is this is totally fixable — and pretty quickly!",                   weight: 3, tones: ['friendly'],     niches: [] },
    { text: "I'd love to help you get this sorted — it's one of those things that makes a real difference.", weight: 3, tones: ['friendly'], niches: [] },

    // ── blunt — shortest possible bridge, often removed by slot config ─
    { text: "I can fix this.",                                                                   weight: 5, tones: ['blunt'], niches: [] },
    { text: "Fixable.",                                                                          weight: 4, tones: ['blunt'], niches: [] },
    { text: "It's a known issue.",                                                               weight: 3, tones: ['blunt'], niches: [] },

    // ── founder — incidental, not a pitch ───────────────────────
    { text: "anyway, thought it was worth flagging.",                                            weight: 4, tones: ['founder'], niches: [] },
    { text: "figured it was the kind of thing worth a quick mention.",                           weight: 4, tones: ['founder'], niches: [] },
    { text: "it's something I've seen come up before — usually not a big lift to sort.",         weight: 3, tones: ['founder'], niches: [] },
    { text: "I've run into this on a few sites — usually fixable without a huge project.",       weight: 2, tones: ['founder'], niches: [] },

    // ── consultant-lite — credible, business-impact framing ──────
    { text: "This is the kind of issue I help businesses address — usually a quick fix with measurable impact.", weight: 4, tones: ['consultant-lite'], niches: [] },
    { text: "I work specifically on this type of problem for businesses like yours.",            weight: 4, tones: ['consultant-lite'], niches: [] },
    { text: "It's a known issue with a clear solution — most businesses can address it quickly.", weight: 3, tones: ['consultant-lite'], niches: [] },
    { text: "I've seen this pattern across a number of similar sites — there's a direct fix.",   weight: 3, tones: ['consultant-lite'], niches: [] },

    // ── conversational — natural bridge, friendly ────────────────
    { text: "The good news is it's not a big thing to fix — actually pretty quick to sort out.", weight: 4, tones: ['conversational'], niches: [] },
    { text: "I've seen this a fair bit and it's usually not a huge lift to sort.",               weight: 4, tones: ['conversational'], niches: [] },
    { text: "The nice thing is it's the kind of thing that looks bigger than it is.",            weight: 3, tones: ['conversational'], niches: [] },
    { text: "Most businesses I've talked to about this were surprised how quickly it came together.", weight: 2, tones: ['conversational'], niches: [] },

    // ── operator — systematic, no emotion ───────────────────────
    { text: "This is a known fix — systematic and fast.",                                        weight: 4, tones: ['operator'], niches: [] },
    { text: "Standard issue with a documented solution.",                                        weight: 4, tones: ['operator'], niches: [] },
    { text: "I've mapped the fix — it's efficient and low disruption.",                          weight: 3, tones: ['operator'], niches: [] },
    { text: "The remediation path is clear — no major overhaul required.",                       weight: 2, tones: ['operator'], niches: [] },

    // ── sdr — momentum, clear value ─────────────────────────────
    { text: "I've helped businesses in your space address this and seen direct conversion impact.", weight: 4, tones: ['sdr'], niches: [] },
    { text: "This is something we can turn around quickly — I'd love to walk you through it.",  weight: 4, tones: ['sdr'], niches: [] },
    { text: "The fix exists — I've done it before for businesses in similar positions.",         weight: 3, tones: ['sdr'], niches: [] },
    { text: "This comes up a lot — and there's a clear way to address it.",                     weight: 3, tones: ['sdr'], niches: [] },

    // ── freelancer — helpful, not salesy ─────────────────────────
    { text: "It's something I help people fix — usually pretty quickly, actually.",              weight: 4, tones: ['freelancer'], niches: [] },
    { text: "This is exactly the kind of thing I work on — and it's usually a quicker fix than it seems.", weight: 4, tones: ['freelancer'], niches: [] },
    { text: "Honestly, it's one of those things that looks big but usually isn't.",              weight: 3, tones: ['freelancer'], niches: [] },
    { text: "I've fixed this kind of thing for a few people — happy to share what worked.",     weight: 2, tones: ['freelancer'], niches: [] },

    // ── curious — exploratory, wondering ────────────────────────
    { text: "It made me wonder if there's a pattern worth exploring further.",                   weight: 4, tones: ['curious'], niches: [] },
    { text: "I've been thinking about why this tends to happen on sites like yours.",            weight: 3, tones: ['curious'], niches: [] },
    { text: "There's an interesting angle here that I think would be worth discussing.",         weight: 3, tones: ['curious'], niches: [] },

    // ── low-pressure — zero push, almost apologetic ──────────────
    { text: "No pressure at all — just thought it might be useful to flag.",                    weight: 4, tones: ['low-pressure'], niches: [] },
    { text: "Totally optional — just thought it was worth knowing about.",                      weight: 4, tones: ['low-pressure'], niches: [] },
    { text: "I'm not pushing anything — just sharing what I noticed.",                          weight: 3, tones: ['low-pressure'], niches: [] },
  ];

  if (typeof window !== 'undefined') {
    window.Outreach = window.Outreach || {};
    window.Outreach.Templates = window.Outreach.Templates || {};
    window.Outreach.Templates.Transitions = TRANSITIONS;
  }
})();
