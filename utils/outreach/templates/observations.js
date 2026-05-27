/**
 * Lead Excavator — Outreach Template: Observations
 * utils/outreach/templates/observations.js
 */
'use strict';
(function () {
  const OBSERVATIONS = [
    // ── Generic / legacy ────────────────────────────────────────
    { text: "I spent a few minutes going through the site in detail.",                       weight: 3, tones: [],             niches: [] },
    { text: "I ran a quick audit of how {{site}} appears to visitors.",                      weight: 3, tones: [],             niches: [] },
    { text: "I looked at the site from a first-time visitor's perspective.",                 weight: 3, tones: [],             niches: [] },
    { text: "I checked a few technical and visual signals on the page.",                     weight: 2, tones: [],             niches: [] },
    { text: "I went through the site the way a potential customer would.",                   weight: 3, tones: [],             niches: [] },
    { text: "After reviewing the site's structure and messaging, I noticed a few things.",   weight: 2, tones: ['professional'], niches: [] },
    { text: "I did a brief analysis of {{site}} from both a UX and conversion standpoint.",  weight: 2, tones: ['professional'], niches: [] },
    { text: "Had a proper look around and noticed something you'd probably want to fix.",    weight: 3, tones: ['casual'],      niches: [] },
    { text: "Clicked around for a bit and spotted something worth flagging.",                weight: 3, tones: ['casual'],      niches: [] },
    { text: "Here's what I noticed:",                                                        weight: 4, tones: ['direct'],      niches: [] },
    { text: "The audit flagged one issue worth addressing:",                                 weight: 3, tones: ['direct'],      niches: [] },
    { text: "I had a look around the site — it's good! But I noticed one thing.",            weight: 3, tones: ['friendly'],    niches: [] },
    { text: "Spent a bit of time on {{site}} and something caught my attention.",            weight: 3, tones: ['friendly'],    niches: [] },

    // ── blunt — clinical, no padding ────────────────────────────
    { text: "Here's the issue:",                                                             weight: 4, tones: ['blunt'], niches: [] },
    { text: "The audit found one clear problem.",                                            weight: 4, tones: ['blunt'], niches: [] },
    { text: "Went through the site. One thing stood out.",                                   weight: 3, tones: ['blunt'], niches: [] },

    // ── founder — casual personal observation ───────────────────
    { text: "Had a proper look through the site.",                                           weight: 4, tones: ['founder'], niches: [] },
    { text: "Spent a few minutes on {{site}} as if I were a potential customer.",            weight: 4, tones: ['founder'], niches: [] },
    { text: "Clicked through the site properly — it's solid overall, but one thing caught my eye.", weight: 3, tones: ['founder'], niches: [] },
    { text: "Went through it fairly thoroughly.",                                            weight: 2, tones: ['founder'], niches: [] },

    // ── consultant-lite — structured, professional, impact-aware ─
    { text: "I reviewed the site's structure, messaging, and conversion flow.",              weight: 4, tones: ['consultant-lite'], niches: [] },
    { text: "After a brief conversion-focused audit, one issue came up clearly.",            weight: 4, tones: ['consultant-lite'], niches: [] },
    { text: "I looked at the site from both a first-visit and technical standpoint.",        weight: 3, tones: ['consultant-lite'], niches: [] },
    { text: "The review covered UX, messaging clarity, and conversion signals.",             weight: 2, tones: ['consultant-lite'], niches: [] },

    // ── conversational — natural, relaxed ───────────────────────
    { text: "I had a good look around the site — nice work overall, but something stood out.", weight: 4, tones: ['conversational'], niches: [] },
    { text: "Spent a bit of time on {{site}} going through it like a first-time visitor.",    weight: 4, tones: ['conversational'], niches: [] },
    { text: "Had a proper browse through the site — it's looking good, but one thing caught my attention.", weight: 3, tones: ['conversational'], niches: [] },
    { text: "Went through it properly and overall it's solid — one thing came up though.",   weight: 2, tones: ['conversational'], niches: [] },

    // ── operator — systems language, friction framing ───────────
    { text: "The audit flagged one friction point in the conversion path.",                  weight: 4, tones: ['operator'], niches: [] },
    { text: "Here's what the review flagged:",                                               weight: 4, tones: ['operator'], niches: [] },
    { text: "Looking at it from a systems perspective, one issue came up consistently.",     weight: 3, tones: ['operator'], niches: [] },
    { text: "The site's core flow is solid — one specific gap came through in the audit.",   weight: 2, tones: ['operator'], niches: [] },

    // ── sdr — curiosity-building ─────────────────────────────────
    { text: "I did a quick review and one thing in particular stood out.",                   weight: 4, tones: ['sdr'], niches: [] },
    { text: "The review surfaced something specific — not generic, one clear issue.",        weight: 4, tones: ['sdr'], niches: [] },
    { text: "Here's what I found:",                                                          weight: 3, tones: ['sdr'], niches: [] },

    // ── freelancer — personal, helpful ──────────────────────────
    { text: "I had a look through the site and it's coming along well — one thing stood out.", weight: 4, tones: ['freelancer'], niches: [] },
    { text: "Spent some time going through {{site}} and noticed something specific.",         weight: 4, tones: ['freelancer'], niches: [] },
    { text: "Went through the site properly and overall it's solid, but one thing caught my attention.", weight: 3, tones: ['freelancer'], niches: [] },

    // ── curious — exploratory, wondering ────────────────────────
    { text: "I spent a bit of time on the site just exploring how it works as a visitor.",   weight: 4, tones: ['curious'], niches: [] },
    { text: "I had a look around and found myself wondering about one particular thing.",    weight: 4, tones: ['curious'], niches: [] },
    { text: "Went through the site with fresh eyes and one question kept coming up.",        weight: 3, tones: ['curious'], niches: [] },
    { text: "The more I looked, the more one specific thing kept standing out.",             weight: 2, tones: ['curious'], niches: [] },

    // ── low-pressure — gentle, minimal alarm ────────────────────
    { text: "Had a quick look through the site — nothing major, just one small thing.",      weight: 4, tones: ['low-pressure'], niches: [] },
    { text: "I was looking at {{site}} and noticed something minor that might be worth a look.", weight: 4, tones: ['low-pressure'], niches: [] },
    { text: "Spent a few minutes on the site and one thing came up — small but worth knowing.", weight: 3, tones: ['low-pressure'], niches: [] },
  ];

  if (typeof window !== 'undefined') {
    window.Outreach = window.Outreach || {};
    window.Outreach.Templates = window.Outreach.Templates || {};
    window.Outreach.Templates.Observations = OBSERVATIONS;
  }
})();
