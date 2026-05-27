/**
 * Lead Excavator — Compliment Signal Definitions
 * utils/outreach/compliments/complimentSignals.js
 *
 * Declarative map of detectable page signals.
 * Each signal describes something observable on a website —
 * detected by complimentBuilder.js inspecting live DOM / page data.
 *
 * Signal shape:
 *   id           {string}   — stable key used in mappings + compatibility
 *   label        {string}   — human-readable name (for debug / UI)
 *   confidence   {number}   — base confidence weight when detected (0–1)
 *   category     {string}   — grouping: 'visual' | 'structure' | 'trust' | 'ux' | 'branding'
 *   detectionHint {string}  — what the detector checks (documentation only)
 *
 * Registered at: window.Outreach.ComplimentSignals
 */

'use strict';

(function () {

  const COMPLIMENT_SIGNALS = [

    // ── VISUAL ────────────────────────────────────────────────
    {
      id:            'clean_layout',
      label:         'Clean layout',
      confidence:    0.80,
      category:      'visual',
      detectionHint: 'Low element density in hero; minimal clutter near fold',
    },
    {
      id:            'strong_hero',
      label:         'Strong hero section',
      confidence:    0.85,
      category:      'visual',
      detectionHint: 'Hero element with H1 + subtext + CTA button present',
    },
    {
      id:            'professional_imagery',
      label:         'Professional imagery',
      confidence:    0.75,
      category:      'visual',
      detectionHint: 'Meaningful <img> or background-image above fold (not stock icon sheet)',
    },
    {
      id:            'premium_typography',
      label:         'Premium typography',
      confidence:    0.72,
      category:      'visual',
      detectionHint: 'Non-system web font loaded (Google Fonts, Typekit, custom @font-face)',
    },
    {
      id:            'strong_visual_hierarchy',
      label:         'Strong visual hierarchy',
      confidence:    0.78,
      category:      'visual',
      detectionHint: 'H1 → H2 → body text size distinction is clear; at least 2 heading levels present',
    },

    // ── BRANDING ──────────────────────────────────────────────
    {
      id:            'modern_branding',
      label:         'Modern branding',
      confidence:    0.82,
      category:      'branding',
      detectionHint: 'Logo present in header; brand colours consistent across hero and nav',
    },
    {
      id:            'consistent_colors',
      label:         'Consistent colour palette',
      confidence:    0.76,
      category:      'branding',
      detectionHint: 'Fewer than 5 distinct button/accent colours detected; palette feels cohesive',
    },
    {
      id:            'polished_layout',
      label:         'Polished overall layout',
      confidence:    0.80,
      category:      'branding',
      detectionHint: 'Adequate whitespace margins; sections visually separated',
    },

    // ── STRUCTURE ─────────────────────────────────────────────
    {
      id:            'organized_navigation',
      label:         'Organised navigation',
      confidence:    0.83,
      category:      'structure',
      detectionHint: 'Nav element with 3–7 links; no broken links in top-level nav',
    },
    {
      id:            'clear_cta_structure',
      label:         'Clear CTA structure',
      confidence:    0.88,
      category:      'structure',
      detectionHint: 'At least one primary CTA button visible above fold',
    },
    {
      id:            'clear_offer_presentation',
      label:         'Clear offer/services presentation',
      confidence:    0.84,
      category:      'structure',
      detectionHint: 'Services/pricing/product section clearly delineated with headings',
    },
    {
      id:            'well_sectioned_content',
      label:         'Well-sectioned content',
      confidence:    0.77,
      category:      'structure',
      detectionHint: '4+ distinct <section> or clearly demarcated content blocks',
    },

    // ── UX ────────────────────────────────────────────────────
    {
      id:            'mobile_friendly',
      label:         'Mobile-friendly structure',
      confidence:    0.80,
      category:      'ux',
      detectionHint: 'Viewport meta tag present; page width <100vw; no horizontal scroll',
    },
    {
      id:            'booking_system',
      label:         'Booking / scheduling system',
      confidence:    0.90,
      category:      'ux',
      detectionHint: 'Calendly / Acuity embed or "book a call" / "schedule" form detected',
    },
    {
      id:            'contact_accessibility',
      label:         'Easy contact accessibility',
      confidence:    0.78,
      category:      'ux',
      detectionHint: 'Phone number or email visually prominent in header or hero',
    },

    // ── TRUST ─────────────────────────────────────────────────
    {
      id:            'testimonials_present',
      label:         'Testimonials present',
      confidence:    0.92,
      category:      'trust',
      detectionHint: 'Section with "testimonial" / "review" / "what clients say" keyword or schema',
    },
    {
      id:            'reviews_present',
      label:         'Reviews / star ratings',
      confidence:    0.90,
      category:      'trust',
      detectionHint: 'Star rating elements, Google review badge, or review widget detected',
    },
    {
      id:            'trust_badges',
      label:         'Trust badges / certifications',
      confidence:    0.88,
      category:      'trust',
      detectionHint: 'Logos of accreditations, SSL badges, payment icons, or association logos',
    },
    {
      id:            'social_links_present',
      label:         'Social links present',
      confidence:    0.74,
      category:      'trust',
      detectionHint: 'Links to Facebook, Instagram, LinkedIn, etc. in header or footer',
    },
    {
      id:            'case_studies_or_portfolio',
      label:         'Case studies / portfolio',
      confidence:    0.87,
      category:      'trust',
      detectionHint: '"Case study" / "our work" / "portfolio" section or page link detected',
    },

  ];

  // ── Build lookup map for O(1) retrieval ───────────────────
  const SIGNAL_MAP = {};
  COMPLIMENT_SIGNALS.forEach(s => { SIGNAL_MAP[s.id] = s; });

  if (typeof window !== 'undefined') {
    window.Outreach = window.Outreach || {};
    window.Outreach.ComplimentSignals = {
      list:   COMPLIMENT_SIGNALS,
      map:    SIGNAL_MAP,
      /** Retrieve a single signal definition by id, or null if unknown. */
      get:    (id) => SIGNAL_MAP[id] || null,
    };
  }

})();
