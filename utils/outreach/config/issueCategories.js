/**
 * Lead Excavator — Issue / Opportunity Categories
 * utils/outreach/config/issueCategories.js
 *
 * Centralised config for the manual issue selectors in the Outreach Builder.
 * Each category has an id, label, and an array of option objects.
 * The last option in each category is always the special "custom" entry.
 *
 * To add a new category or option: extend the ISSUE_CATEGORIES array below.
 */

'use strict';

(function () {

  const ISSUE_CATEGORIES = [
    {
      id:      'website_ux',
      label:   'Website & UX',
      options: [
        { id: 'slow_load',          label: 'Website loads slowly' },
        { id: 'weak_mobile',        label: 'Weak mobile experience' },
        { id: 'outdated_design',    label: 'Outdated design' },
        { id: 'confusing_layout',   label: 'Confusing layout' },
        { id: 'weak_impression',    label: 'Weak first impression' },
        { id: 'no_clear_offer',     label: 'No clear offer' },
        { id: 'weak_branding',      label: 'Weak branding' },
        { id: 'weak_cta',           label: 'Weak call-to-action' },
        { id: 'hard_to_contact',    label: 'Hard to contact' },
        { id: 'feels_outdated',     label: 'Website feels outdated' },
        { id: 'custom',             label: 'Custom issue…', isCustom: true },
      ],
    },
    {
      id:      'leads_conversions',
      label:   'Leads & Conversions',
      options: [
        { id: 'no_lead_capture',    label: 'No lead capture system' },
        { id: 'missing_form',       label: 'Missing contact form' },
        { id: 'no_email_collect',   label: 'No email collection' },
        { id: 'weak_conversion',    label: 'Weak conversion flow' },
        { id: 'no_urgency',         label: 'No urgency in offer' },
        { id: 'missing_testimonials',label: 'Missing testimonials' },
        { id: 'missing_reviews',    label: 'Missing reviews' },
        { id: 'weak_trust',         label: 'Weak trust signals' },
        { id: 'weak_pricing',       label: 'Weak pricing presentation' },
        { id: 'losing_mobile',      label: 'Losing mobile conversions' },
        { id: 'custom',             label: 'Custom issue…', isCustom: true },
      ],
    },
    {
      id:      'marketing_presence',
      label:   'Marketing & Online Presence',
      options: [
        { id: 'weak_seo',           label: 'Weak SEO' },
        { id: 'no_meta_pixel',      label: 'No Meta Pixel' },
        { id: 'no_ga',              label: 'No Google Analytics' },
        { id: 'weak_social',        label: 'Weak social media presence' },
        { id: 'inactive_instagram', label: 'Inactive Instagram' },
        { id: 'weak_local_seo',     label: 'Weak local SEO' },
        { id: 'missing_g_reviews',  label: 'Missing Google reviews' },
        { id: 'weak_brand_pos',     label: 'Weak brand positioning' },
        { id: 'no_email_marketing', label: 'No email marketing' },
        { id: 'weak_visibility',    label: 'Weak online visibility' },
        { id: 'custom',             label: 'Custom issue…', isCustom: true },
      ],
    },
  ];

  if (typeof window !== 'undefined') {
    window.Outreach = window.Outreach || {};
    window.Outreach.IssueCategories = ISSUE_CATEGORIES;
  }

})();
