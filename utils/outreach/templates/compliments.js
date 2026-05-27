/**
 * Lead Excavator — Outreach Template: Compliments
 * utils/outreach/templates/compliments.js
 * Used in long-length messages only.
 */
'use strict';
(function () {
  const COMPLIMENTS = [
    // ── Legacy baseTone pools ────────────────────────────────────
    { text: "Your site has a clean, professional look that clearly communicates your value.",          weight: 3, tones: ['professional'], niches: [] },
    { text: "Your positioning is clear and your messaging reads well.",                               weight: 3, tones: ['professional'], niches: [] },
    { text: "It's evident you've put real thought into how you present your business.",               weight: 2, tones: ['professional'], niches: [] },
    { text: "The site loads quickly and the layout communicates trust effectively.",                  weight: 2, tones: ['professional'], niches: [] },
    { text: "The site looks solid — clean design and easy to navigate.",                              weight: 3, tones: ['casual'],       niches: [] },
    { text: "Honestly, nice site. It's clear what you do straight away.",                             weight: 3, tones: ['casual'],       niches: [] },
    { text: "Your branding feels cohesive — hard to get right.",                                      weight: 2, tones: ['casual'],       niches: [] },
    { text: "Your core offer is well-defined and easy to understand.",                                weight: 3, tones: ['direct'],       niches: [] },
    { text: "The site communicates what you do clearly — that's rarer than it sounds.",               weight: 3, tones: ['direct'],       niches: [] },
    { text: "Your site looks great — the design really reflects the quality of what you offer!",     weight: 3, tones: ['friendly'],     niches: [] },
    { text: "Love the aesthetic — it feels trustworthy and polished.",                                weight: 3, tones: ['friendly'],     niches: [] },
    { text: "You've clearly put a lot of care into how the brand comes across.",                      weight: 2, tones: ['friendly'],     niches: [] },
    { text: "Your portfolio speaks for itself — the work is impressive.",                             weight: 3, tones: [],               niches: ['agency', 'freelance', 'creative'] },
    { text: "The product descriptions are detailed and build confidence — that matters in e-commerce.", weight: 3, tones: [],             niches: ['ecommerce', 'retail'] },
    { text: "Your case studies are compelling — they do a lot of the selling for you.",               weight: 3, tones: [],               niches: ['saas', 'agency', 'consulting'] },

    // ── blunt — observational, not flattering, almost matter-of-fact ─
    { text: "The offer is clear. That part works.",                                                   weight: 4, tones: ['blunt'], niches: [] },
    { text: "Site structure is solid. Navigation is clean.",                                          weight: 4, tones: ['blunt'], niches: [] },
    { text: "The branding is consistent. That's worth noting.",                                       weight: 3, tones: ['blunt'], niches: [] },

    // ── founder — casual, genuine, not over the top ──────────────
    { text: "the site looks like something you've actually put thought into — rarer than it sounds.", weight: 4, tones: ['founder'], niches: [] },
    { text: "decent setup overall — the branding feels pretty coherent.",                             weight: 4, tones: ['founder'], niches: [] },
    { text: "it's clearly not a template job — the effort shows.",                                   weight: 3, tones: ['founder'], niches: [] },
    { text: "the site holds together well — it's got a clear identity.",                             weight: 2, tones: ['founder'], niches: [] },

    // ── consultant-lite — structured, professional observation ────
    { text: "The site communicates your core offer clearly — that's harder to achieve than most people realise.", weight: 4, tones: ['consultant-lite'], niches: [] },
    { text: "Your messaging is well-positioned and the site structure supports it.",                  weight: 4, tones: ['consultant-lite'], niches: [] },
    { text: "The site presents well — clean, credible, and easy to navigate.",                        weight: 3, tones: ['consultant-lite'], niches: [] },
    { text: "Your value proposition comes through clearly on first read.",                            weight: 2, tones: ['consultant-lite'], niches: [] },

    // ── conversational — warm, genuine, natural ──────────────────
    { text: "Honestly, nice site — it's clearly been put together with some care.",                  weight: 4, tones: ['conversational'], niches: [] },
    { text: "The site looks great, really — clean, professional feel.",                              weight: 4, tones: ['conversational'], niches: [] },
    { text: "It's a nice-looking site — you can tell it's been looked after.",                       weight: 3, tones: ['conversational'], niches: [] },
    { text: "The branding is cohesive and the layout makes it easy to follow.",                      weight: 2, tones: ['conversational'], niches: [] },

    // ── operator — factual, no flattery ──────────────────────────
    { text: "The core site architecture is solid.",                                                   weight: 4, tones: ['operator'], niches: [] },
    { text: "The offering is clearly defined — good signal clarity.",                                 weight: 4, tones: ['operator'], niches: [] },
    { text: "Page load is acceptable and the layout doesn't fight the user.",                         weight: 3, tones: ['operator'], niches: [] },

    // ── sdr — polished, positions them before the pivot ──────────
    { text: "Your site does a solid job of communicating your value proposition clearly.",            weight: 4, tones: ['sdr'], niches: [] },
    { text: "The site looks polished and positions you well in the space.",                           weight: 4, tones: ['sdr'], niches: [] },
    { text: "Your messaging stands out — you clearly know who you're talking to.",                   weight: 3, tones: ['sdr'], niches: [] },
    { text: "The site reads well — professional, credible, clear.",                                  weight: 2, tones: ['sdr'], niches: [] },

    // ── freelancer — genuine, not corporate ──────────────────────
    { text: "Nice site — it's clean, easy to navigate, and actually communicates what you do.",      weight: 4, tones: ['freelancer'], niches: [] },
    { text: "I like the look of it — it's got a clear identity which is hard to pull off.",          weight: 4, tones: ['freelancer'], niches: [] },
    { text: "The site's a good one — feels authentic, not templated.",                               weight: 3, tones: ['freelancer'], niches: [] },
    { text: "Good clean site — you can tell it's been properly thought through.",                    weight: 2, tones: ['freelancer'], niches: [] },

    // ── curious — observational, genuine ────────────────────────
    { text: "There's clearly some genuine thinking behind how the site is put together.",            weight: 4, tones: ['curious'], niches: [] },
    { text: "The site has a distinct feel to it — you can tell it's been considered carefully.",     weight: 4, tones: ['curious'], niches: [] },
    { text: "I like how the site is structured — it invites rather than pushes.",                    weight: 3, tones: ['curious'], niches: [] },

    // ── low-pressure — understated, genuine ──────────────────────
    { text: "For what it's worth, the site looks good — clean and approachable.",                    weight: 4, tones: ['low-pressure'], niches: [] },
    { text: "The site has a nice feel — friendly without trying too hard.",                          weight: 4, tones: ['low-pressure'], niches: [] },
    { text: "It's a solid site — clearly been given proper attention.",                              weight: 3, tones: ['low-pressure'], niches: [] },
  ];

  if (typeof window !== 'undefined') {
    window.Outreach = window.Outreach || {};
    window.Outreach.Templates = window.Outreach.Templates || {};
    window.Outreach.Templates.Compliments = COMPLIMENTS;
  }
})();
