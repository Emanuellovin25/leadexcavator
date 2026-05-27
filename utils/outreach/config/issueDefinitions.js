/**
 * Lead Excavator — Issue Definitions
 * utils/outreach/config/issueDefinitions.js
 *
 * Metadata map for every selectable issue ID.
 * Keys must match ids in issueCategories.js.
 *
 * Fields:
 *   category    — broad grouping: 'ux' | 'conversion' | 'trust' | 'seo' | 'marketing'
 *   mergeGroup  — key used by issueMergeGroups.js to cluster related issues
 *   severity    — 'high' | 'medium' | 'low'
 */

'use strict';

(function () {

  const ISSUE_DEFINITIONS = {

    // ── Website & UX ─────────────────────────────────────────
    slow_load:          { category: 'ux',         mergeGroup: 'ux_performance',  severity: 'high'   },
    weak_mobile:        { category: 'ux',         mergeGroup: 'ux_performance',  severity: 'high'   },
    outdated_design:    { category: 'ux',         mergeGroup: 'ux_design',       severity: 'medium' },
    confusing_layout:   { category: 'ux',         mergeGroup: 'ux_design',       severity: 'medium' },
    weak_impression:    { category: 'ux',         mergeGroup: 'ux_design',       severity: 'medium' },
    no_clear_offer:     { category: 'conversion', mergeGroup: 'conversion',      severity: 'high'   },
    weak_branding:      { category: 'trust',      mergeGroup: 'trust',           severity: 'medium' },
    weak_cta:           { category: 'conversion', mergeGroup: 'conversion',      severity: 'high'   },
    hard_to_contact:    { category: 'conversion', mergeGroup: 'conversion',      severity: 'high'   },
    feels_outdated:     { category: 'ux',         mergeGroup: 'ux_design',       severity: 'medium' },

    // ── Leads & Conversions ───────────────────────────────────
    no_lead_capture:    { category: 'conversion', mergeGroup: 'conversion',      severity: 'high'   },
    missing_form:       { category: 'conversion', mergeGroup: 'conversion',      severity: 'high'   },
    no_email_collect:   { category: 'conversion', mergeGroup: 'conversion',      severity: 'medium' },
    weak_conversion:    { category: 'conversion', mergeGroup: 'conversion',      severity: 'high'   },
    no_urgency:         { category: 'conversion', mergeGroup: 'conversion',      severity: 'low'    },
    missing_testimonials:{ category: 'trust',     mergeGroup: 'trust',           severity: 'medium' },
    missing_reviews:    { category: 'trust',      mergeGroup: 'trust',           severity: 'medium' },
    weak_trust:         { category: 'trust',      mergeGroup: 'trust',           severity: 'high'   },
    weak_pricing:       { category: 'conversion', mergeGroup: 'conversion',      severity: 'medium' },
    losing_mobile:      { category: 'ux',         mergeGroup: 'ux_performance',  severity: 'high'   },

    // ── Marketing & Presence ─────────────────────────────────
    weak_seo:           { category: 'seo',        mergeGroup: 'seo_marketing',   severity: 'high'   },
    no_meta_pixel:      { category: 'marketing',  mergeGroup: 'seo_marketing',   severity: 'low'    },
    no_ga:              { category: 'marketing',  mergeGroup: 'seo_marketing',   severity: 'low'    },
    weak_social:        { category: 'marketing',  mergeGroup: 'seo_marketing',   severity: 'low'    },
    inactive_instagram: { category: 'marketing',  mergeGroup: 'seo_marketing',   severity: 'low'    },
    weak_local_seo:     { category: 'seo',        mergeGroup: 'seo_marketing',   severity: 'high'   },
    missing_g_reviews:  { category: 'trust',      mergeGroup: 'trust',           severity: 'medium' },
    weak_brand_pos:     { category: 'trust',      mergeGroup: 'trust',           severity: 'medium' },
    no_email_marketing: { category: 'marketing',  mergeGroup: 'seo_marketing',   severity: 'medium' },
    weak_visibility:    { category: 'seo',        mergeGroup: 'seo_marketing',   severity: 'high'   },
  };

  if (typeof window !== 'undefined') {
    window.Outreach = window.Outreach || {};
    window.Outreach.IssueDefinitions = ISSUE_DEFINITIONS;
  }

})();
