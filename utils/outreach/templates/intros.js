/**
 * Lead Excavator — Outreach Template: Intros
 * utils/outreach/templates/intros.js
 */
'use strict';
(function () {
  const INTROS = [
    // ── Legacy baseTone pools ────────────────────────────────────
    { text: "I came across {{site}} and wanted to reach out.",                                   weight: 3, tones: ['professional'], niches: [] },
    { text: "I was researching businesses in your space and found {{site}}.",                    weight: 3, tones: ['professional'], niches: [] },
    { text: "I noticed {{site}} while looking into companies like yours.",                       weight: 2, tones: ['professional'], niches: [] },
    { text: "Hi{{name}}, I was reviewing {{site}} and had a quick thought to share.",            weight: 3, tones: ['professional'], niches: [] },
    { text: "Hi{{name}}, I stumbled across {{site}} and something caught my eye.",               weight: 2, tones: ['professional'], niches: [] },
    { text: "Hey{{name}}, just came across {{site}} — really like what you're building.",        weight: 3, tones: ['casual'],       niches: [] },
    { text: "Hey{{name}}, found {{site}} while browsing and had to reach out.",                  weight: 3, tones: ['casual'],       niches: [] },
    { text: "Hey{{name}} — quick note about {{site}}.",                                          weight: 2, tones: ['casual'],       niches: [] },
    { text: "Stumbled onto {{site}} today and wanted to drop you a line.",                       weight: 3, tones: ['casual'],       niches: [] },
    { text: "I reviewed {{site}} and spotted something worth a conversation.",                   weight: 4, tones: ['direct'],       niches: [] },
    { text: "Quick note after looking at {{site}}.",                                             weight: 4, tones: ['direct'],       niches: [] },
    { text: "Looked at {{site}} — want to show you something relevant.",                         weight: 3, tones: ['direct'],       niches: [] },
    { text: "Hi{{name}} — I analyzed {{site}} and have a specific observation.",                 weight: 3, tones: ['direct'],       niches: [] },
    { text: "Hi{{name}}! I was checking out {{site}} and wanted to share something.",            weight: 3, tones: ['friendly'],     niches: [] },
    { text: "Hey{{name}}! Love what you're doing over at {{site}}.",                             weight: 3, tones: ['friendly'],     niches: [] },
    { text: "Hi{{name}}, I came across {{site}} and had to reach out — great work!",             weight: 2, tones: ['friendly'],     niches: [] },

    // ── blunt — no softening, no greeting, direct observation ───
    { text: "Checked {{site}}.",                                                                  weight: 4, tones: ['blunt'], niches: [] },
    { text: "Looked at {{site}} — found something.",                                             weight: 4, tones: ['blunt'], niches: [] },
    { text: "Hi{{name}} — quick note on {{site}}.",                                              weight: 3, tones: ['blunt'], niches: [] },
    { text: "Reviewed {{site}}. One thing stood out.",                                           weight: 3, tones: ['blunt'], niches: [] },
    { text: "{{site}} — spotted an issue worth mentioning.",                                     weight: 2, tones: ['blunt'], niches: [] },

    // ── founder — uneven rhythm, human, personal observation ────
    { text: "Hey{{name}}, was poking around {{site}} earlier and something stuck with me.",      weight: 4, tones: ['founder'], niches: [] },
    { text: "Hey{{name}}, had a look at {{site}} the other day and one thing caught my eye.",    weight: 4, tones: ['founder'], niches: [] },
    { text: "Hi{{name}} — saw {{site}} earlier and couldn't not say something.",                 weight: 3, tones: ['founder'], niches: [] },
    { text: "Hey, caught {{site}} today — one thing stood out.",                                 weight: 3, tones: ['founder'], niches: [] },
    { text: "Hey{{name}}, was going through some sites and {{site}} came up — noticed something.", weight: 2, tones: ['founder'], niches: [] },

    // ── consultant-lite — credible, conversion-framed, specific ─
    { text: "Hi{{name}}, I was reviewing {{site}} from a conversion standpoint and spotted something worth flagging.", weight: 4, tones: ['consultant-lite'], niches: [] },
    { text: "I ran a quick audit on {{site}} and identified one issue with a clear fix.",        weight: 4, tones: ['consultant-lite'], niches: [] },
    { text: "Hi{{name}}, I was looking at {{site}} and noticed a specific gap that's likely affecting your results.", weight: 3, tones: ['consultant-lite'], niches: [] },
    { text: "After reviewing {{site}} from a visitor and conversion perspective, one issue came up consistently.", weight: 3, tones: ['consultant-lite'], niches: [] },
    { text: "Hi{{name}}, I work with businesses on site performance and noticed something on {{site}} worth a conversation.", weight: 2, tones: ['consultant-lite'], niches: [] },

    // ── conversational — flows naturally, low pressure ───────────
    { text: "Hey{{name}}, so I was looking at {{site}} the other day and something caught my eye.",       weight: 4, tones: ['conversational'], niches: [] },
    { text: "Hi{{name}}, I had a good browse through {{site}} and wanted to share something I noticed.",  weight: 4, tones: ['conversational'], niches: [] },
    { text: "Hey{{name}} — came across {{site}} while doing some research and had a thought to pass along.", weight: 3, tones: ['conversational'], niches: [] },
    { text: "Hi{{name}}, spent a bit of time on {{site}} recently and there's one thing I kept coming back to.", weight: 3, tones: ['conversational'], niches: [] },
    { text: "Hey{{name}}, I was looking at {{site}} and something stood out — thought it was worth mentioning.", weight: 2, tones: ['conversational'], niches: [] },

    // ── minimal — ultra short, no filler ────────────────────────
    { text: "Looked at {{site}}.",                                                               weight: 4, tones: ['minimal'], niches: [] },
    { text: "Quick note on {{site}}.",                                                           weight: 4, tones: ['minimal'], niches: [] },
    { text: "Hi{{name}} — one thing on {{site}}.",                                               weight: 3, tones: ['minimal'], niches: [] },
    { text: "{{site}} — noticed something.",                                                     weight: 2, tones: ['minimal'], niches: [] },

    // ── operator — audit/systems framing, practical ──────────────
    { text: "Ran a quick audit on {{site}} and flagged something worth addressing.",              weight: 4, tones: ['operator'], niches: [] },
    { text: "Reviewed {{site}} from a conversion and performance standpoint — one issue came up.", weight: 4, tones: ['operator'], niches: [] },
    { text: "Hi{{name}} — I looked at {{site}} the way a potential customer would and spotted a friction point.", weight: 3, tones: ['operator'], niches: [] },
    { text: "Went through {{site}} systematically and one thing came up that's worth addressing.", weight: 3, tones: ['operator'], niches: [] },
    { text: "Hi{{name}}, I reviewed {{site}} and the audit flagged one specific issue.",          weight: 2, tones: ['operator'], niches: [] },

    // ── sdr — hook-first, urgency, commercially aware ───────────
    { text: "Hi{{name}}, I noticed something on {{site}} that's worth a quick conversation.",    weight: 4, tones: ['sdr'], niches: [] },
    { text: "I was reviewing {{site}} and spotted something specific that could be moving the needle against you.", weight: 4, tones: ['sdr'], niches: [] },
    { text: "Hi{{name}} — I found one thing on {{site}} that I suspect is costing you conversions every week.", weight: 4, tones: ['sdr'], niches: [] },
    { text: "Quick one — I looked at {{site}} and there's something I'd want to flag if this were my site.", weight: 3, tones: ['sdr'], niches: [] },
    { text: "Hi{{name}}, I did a fast review of {{site}} and there's a specific issue that's worth your attention.", weight: 3, tones: ['sdr'], niches: [] },

    // ── freelancer — personal, independent, helpful ──────────────
    { text: "Hey{{name}}, came across {{site}} while doing some research and had to reach out.",                   weight: 4, tones: ['freelancer'], niches: [] },
    { text: "Hi{{name}}, I was checking out {{site}} and noticed something you'd probably want to know about.",    weight: 4, tones: ['freelancer'], niches: [] },
    { text: "Hey — I looked at {{site}} recently and spotted something that might be useful to flag.",             weight: 3, tones: ['freelancer'], niches: [] },
    { text: "Hey{{name}}, I was browsing {{site}} and one thing stood out enough that I figured I'd mention it.", weight: 3, tones: ['freelancer'], niches: [] },
    { text: "Hi{{name}} — came across {{site}} and noticed something specific. Thought it was worth a note.",     weight: 2, tones: ['freelancer'], niches: [] },

    // ── curious — question-framed, exploratory ───────────────────
    { text: "Hi{{name}}, I was exploring {{site}} and ended up with one question that turned into something more specific.", weight: 4, tones: ['curious'], niches: [] },
    { text: "Hey{{name}}, I was looking at {{site}} and noticed something that made me curious.",                  weight: 4, tones: ['curious'], niches: [] },
    { text: "Hi{{name}} — I spent some time on {{site}} and one thing kept coming up. Wanted to ask about it.",   weight: 3, tones: ['curious'], niches: [] },
    { text: "I was exploring {{site}} as a visitor and found myself wondering about something specific.",          weight: 3, tones: ['curious'], niches: [] },
    { text: "Hey{{name}}, I had a look at {{site}} and something made me stop and think — figured I'd mention it.", weight: 2, tones: ['curious'], niches: [] },

    // ── low-pressure — soft, no urgency, explicit opt-out ────────
    { text: "Hi{{name}}, just came across {{site}} and noticed something that might be worth knowing about.",      weight: 4, tones: ['low-pressure'], niches: [] },
    { text: "Hey{{name}} — I was looking at {{site}} and noticed one thing. Totally fine to ignore this, just thought I'd mention it.", weight: 4, tones: ['low-pressure'], niches: [] },
    { text: "Hi{{name}}, I had a look at {{site}} and there's one small thing that stood out. No pressure — just wanted to share it.", weight: 3, tones: ['low-pressure'], niches: [] },
    { text: "Hey{{name}} — came across {{site}} and noticed something. Sharing it in case it's useful, nothing more.", weight: 3, tones: ['low-pressure'], niches: [] },
    { text: "Hi{{name}}, I was looking at {{site}} and one thing caught my attention. Worth mentioning, probably not urgent.", weight: 2, tones: ['low-pressure'], niches: [] },

    // ── Observation-first (theme-tagged) ───────────────────────
    { text: "{{business}}'s search listing looks incomplete — missing key metadata.",              weight: 5, tones: [], niches: [], themes: ['seo'] },
    { text: "Search visibility on {{site}} could be stronger — one SEO gap stood out.",           weight: 4, tones: ['professional'], niches: [], themes: ['seo'] },
    { text: "Hey{{name}} — {{site}} doesn't scale well on mobile from what I saw.",                weight: 5, tones: ['founder', 'casual'], niches: [], themes: ['mobile'] },
    { text: "The mobile experience on {{business}} breaks in a few spots.",                       weight: 4, tones: [], niches: [], themes: ['mobile'] },
    { text: "{{site}} loads slower than similar sites — visitors may bounce before reading.",     weight: 4, tones: [], niches: [], themes: ['performance'] },
    { text: "There's no obvious next step on {{site}} for visitors who want to get in touch.",     weight: 5, tones: [], niches: [], themes: ['conversion'] },
    { text: "Browsers flag {{site}} as not secure — that trust hit happens before anyone converts.", weight: 5, tones: [], niches: [], themes: ['trust'] },
    { text: "Hi{{name}} — one thing on {{site}} around how visitors convert.",                     weight: 4, tones: ['consultant-lite'], niches: [], themes: ['conversion'] },
    { text: "Quick note on {{business}}'s online presence — one gap in visibility.",             weight: 4, tones: [], niches: [], themes: ['marketing'] },
  ];

  if (typeof window !== 'undefined') {
    window.Outreach = window.Outreach || {};
    window.Outreach.Templates = window.Outreach.Templates || {};
    window.Outreach.Templates.Intros = INTROS;
  }
})();
