/**
 * Lead Excavator — Outreach Template: CTAs
 * utils/outreach/templates/ctas.js
 */
'use strict';
(function () {
  const CTAS = [
    // ── Legacy baseTone pools ────────────────────────────────────
    { text: "Would you be open to a 15-minute call to discuss what I found?",                     weight: 4, tones: ['professional'], niches: [] },
    { text: "Happy to share the full findings if you'd like — just reply to this.",              weight: 4, tones: ['professional'], niches: [] },
    { text: "If it's useful, I can put together a brief summary of what I'd recommend. Worth a look?", weight: 3, tones: ['professional'], niches: [] },
    { text: "Would it make sense to connect this week? I can walk you through what I found.",    weight: 3, tones: ['professional'], niches: [] },
    { text: "I can share the full audit — no cost, no obligation. Interested?",                  weight: 3, tones: ['professional'], niches: [] },
    { text: "Worth a quick chat? I can explain what I found in 10 minutes.",                     weight: 4, tones: ['casual'],       niches: [] },
    { text: "Want me to send over what I found? Happy to share it for free.",                    weight: 4, tones: ['casual'],       niches: [] },
    { text: "Up for a quick call to go over it? Totally informal.",                              weight: 3, tones: ['casual'],       niches: [] },
    { text: "Let me know if you'd like the full breakdown — took me 5 minutes to pull together.", weight: 3, tones: ['casual'],      niches: [] },
    { text: "Interested? Reply and I'll send the details.",                                       weight: 5, tones: ['direct'],      niches: [] },
    { text: "Worth 10 minutes? I can walk you through it.",                                      weight: 4, tones: ['direct'],      niches: [] },
    { text: "Reply yes and I'll send the full report.",                                          weight: 4, tones: ['direct'],      niches: [] },
    { text: "Open to a call this week?",                                                         weight: 3, tones: ['direct'],      niches: [] },
    { text: "Would love to chat if you're open to it — totally low-key!",                        weight: 4, tones: ['friendly'],    niches: [] },
    { text: "Happy to send over the full audit as a gift — no strings attached!",               weight: 4, tones: ['friendly'],    niches: [] },
    { text: "Would a quick 10-minute chat be okay? I promise it'll be worth your time!",        weight: 3, tones: ['friendly'],    niches: [] },

    // ── blunt — 2-5 words, no filler ────────────────────────────
    { text: "Interested? Reply.",                                                                 weight: 5, tones: ['blunt'], niches: [] },
    { text: "Worth a chat?",                                                                     weight: 5, tones: ['blunt'], niches: [] },
    { text: "Open to it?",                                                                       weight: 4, tones: ['blunt'], niches: [] },
    { text: "Reply if curious.",                                                                 weight: 4, tones: ['blunt'], niches: [] },
    { text: "10 minutes. Worth it.",                                                             weight: 3, tones: ['blunt'], niches: [] },

    // ── founder — soft, almost an afterthought ───────────────────
    { text: "happy to chat if useful",                                                           weight: 5, tones: ['founder'], niches: [] },
    { text: "let me know if it's worth a quick call",                                            weight: 4, tones: ['founder'], niches: [] },
    { text: "anyway, I'm around if you want to dig into it",                                    weight: 4, tones: ['founder'], niches: [] },
    { text: "no pressure — just happy to share what I found if it's helpful",                   weight: 4, tones: ['founder'], niches: [] },
    { text: "drop me a line if you want to talk through it",                                    weight: 3, tones: ['founder'], niches: [] },

    // ── consultant-lite — professional ask, specific ─────────────
    { text: "Worth a 20-minute call to walk through what I found?",                             weight: 4, tones: ['consultant-lite'], niches: [] },
    { text: "I can share a brief summary of my findings — no cost. Worth a look?",             weight: 4, tones: ['consultant-lite'], niches: [] },
    { text: "Would you be open to a quick conversation about this?",                            weight: 4, tones: ['consultant-lite'], niches: [] },
    { text: "I can put together a short recommendation — just reply and I'll send it over.",   weight: 3, tones: ['consultant-lite'], niches: [] },
    { text: "Happy to share the full audit — no obligation. Useful?",                           weight: 3, tones: ['consultant-lite'], niches: [] },

    // ── conversational — relaxed, no pressure ────────────────────
    { text: "Would it be useful if I sent you the full breakdown? Happy to do that.",           weight: 4, tones: ['conversational'], niches: [] },
    { text: "Up for a quick informal chat about it? No pressure at all.",                       weight: 4, tones: ['conversational'], niches: [] },
    { text: "Let me know if you'd like to talk through it — totally relaxed conversation.",     weight: 3, tones: ['conversational'], niches: [] },
    { text: "If you're curious about the full details, I'm happy to share them.",               weight: 3, tones: ['conversational'], niches: [] },
    { text: "Happy to explain what I found if that'd be helpful.",                              weight: 2, tones: ['conversational'], niches: [] },

    // ── minimal — 1 line, low pressure ──────────────────────────
    { text: "Worth a call?",                                                                     weight: 5, tones: ['minimal'], niches: [] },
    { text: "Reply if interested.",                                                              weight: 5, tones: ['minimal'], niches: [] },
    { text: "Happy to share the details.",                                                       weight: 4, tones: ['minimal'], niches: [] },
    { text: "Let me know.",                                                                      weight: 3, tones: ['minimal'], niches: [] },

    // ── operator — specific, practical ask ───────────────────────
    { text: "Want the full audit report? I can send it over.",                                   weight: 4, tones: ['operator'], niches: [] },
    { text: "15 minutes to walk through the findings?",                                         weight: 4, tones: ['operator'], niches: [] },
    { text: "Open to a quick scope call?",                                                       weight: 4, tones: ['operator'], niches: [] },
    { text: "Happy to share the detailed breakdown — reply and I'll send it.",                  weight: 3, tones: ['operator'], niches: [] },
    { text: "Worth a call to go through it properly?",                                          weight: 3, tones: ['operator'], niches: [] },

    // ── sdr — specific, time-bound, momentum ────────────────────
    { text: "Are you free for 15 minutes this week? I can walk you through exactly what I found.", weight: 5, tones: ['sdr'], niches: [] },
    { text: "What does your calendar look like for a quick call this week?",                    weight: 4, tones: ['sdr'], niches: [] },
    { text: "Want me to send over a brief summary? I can have it to you by tomorrow.",          weight: 4, tones: ['sdr'], niches: [] },
    { text: "I'd love to schedule 15 minutes — when works for you?",                            weight: 3, tones: ['sdr'], niches: [] },
    { text: "Would Thursday or Friday work for a quick call?",                                   weight: 3, tones: ['sdr'], niches: [] },

    // ── freelancer — helpful, low-key ────────────────────────────
    { text: "Happy to share the full notes if that'd be useful — no strings.",                  weight: 4, tones: ['freelancer'], niches: [] },
    { text: "Would a quick call make sense? Totally low-key.",                                  weight: 4, tones: ['freelancer'], niches: [] },
    { text: "Let me know if you want to see what I found — happy to share.",                    weight: 4, tones: ['freelancer'], niches: [] },
    { text: "Worth a quick chat? I can explain it in 10 minutes.",                              weight: 3, tones: ['freelancer'], niches: [] },
    { text: "No pressure — just happy to send over the details if you're interested.",          weight: 3, tones: ['freelancer'], niches: [] },

    // ── curious — invite dialogue, not a sales pitch ─────────────
    { text: "I'd be curious to hear your take on this — would you be up for a quick call?",    weight: 4, tones: ['curious'], niches: [] },
    { text: "Would you be open to a conversation? I'd genuinely like to understand the context better.", weight: 4, tones: ['curious'], niches: [] },
    { text: "Happy to share what I found and hear your thoughts on it.",                        weight: 4, tones: ['curious'], niches: [] },
    { text: "Would a quick chat make sense? I have some questions as much as observations.",    weight: 3, tones: ['curious'], niches: [] },
    { text: "Curious what you think — worth a quick conversation?",                             weight: 3, tones: ['curious'], niches: [] },

    // ── low-pressure — explicit opt-out, zero urgency ────────────
    { text: "Totally fine if not, but I'm happy to share what I found if you're curious.",     weight: 5, tones: ['low-pressure'], niches: [] },
    { text: "No expectation at all — just thought it was worth mentioning.",                    weight: 5, tones: ['low-pressure'], niches: [] },
    { text: "If you want to chat about it, I'm around. If not, no worries at all.",             weight: 4, tones: ['low-pressure'], niches: [] },
    { text: "Up to you entirely — just wanted to flag it.",                                     weight: 4, tones: ['low-pressure'], niches: [] },
    { text: "Happy to share more if useful — completely your call.",                            weight: 3, tones: ['low-pressure'], niches: [] },
  ];

  if (typeof window !== 'undefined') {
    window.Outreach = window.Outreach || {};
    window.Outreach.Templates = window.Outreach.Templates || {};
    window.Outreach.Templates.CTAs = CTAS;
  }
})();
