/**
 * Lead Excavator — Issue Merge Groups
 * utils/outreach/config/issueMergeGroups.js
 *
 * Defines how related issues collapse into a single contextual observation
 * when multiple issues from the same group are selected.
 *
 * Each group has:
 *   label         — short human label for this cluster (used internally)
 *   mergedObservations — tone-keyed merged sentences (used when 2+ issues
 *                        from this group are selected together)
 *   primaryIssues — which issue ids are "dominant" if this group fires;
 *                   the primary drives the CTA angle
 *
 * Logic in contextualMessageBuilder:
 *   - If 2+ issues share a mergeGroup → use the group's mergedObservations
 *   - If only 1 issue from a group → use that issue's own contextualObservations
 *   - Non-grouped issues fall back to their own templates
 *
 * To add a new merge group:
 *   1. Define it here
 *   2. Reference the mergeGroup key in issueDefinitions.js for relevant issues
 */

'use strict';

(function () {

  const ISSUE_MERGE_GROUPS = {

    conversion: {
      label: 'Conversion & Leads',
      primaryIssues: ['weak_conversion', 'no_lead_capture', 'weak_cta'],
      mergedObservations: {
        professional: [
          "I noticed a few friction points in the customer journey that may be reducing conversions — there are some relatively straightforward improvements worth exploring.",
          "The conversion path has some gaps that are likely causing visitors to drop off before taking action.",
          "There are a few areas in the lead capture and conversion flow that could be tightened up to better turn visitors into inquiries.",
        ],
        casual: [
          "There are a few things getting in the way between someone visiting the site and actually reaching out — worth looking at.",
          "The conversion flow could be a bit smoother — right now there are a few spots where people probably drop off.",
          "A few small friction points in the journey from landing on the site to getting in touch are probably costing you leads.",
        ],
        direct: [
          "Conversion flow has multiple friction points — fixing them would directly increase inquiry rates.",
          "Several conversion gaps identified — each one is independently costing you leads.",
        ],
        friendly: [
          "I noticed a few opportunities in the conversion flow that are worth looking at — the kind of changes that tend to bring in more inquiries without needing more traffic.",
          "There are a couple of places in the customer journey where people are probably dropping off. Smoothing those out tends to make a real difference.",
        ],
      },
    },

    trust: {
      label: 'Trust & Credibility',
      primaryIssues: ['weak_trust', 'missing_testimonials', 'missing_reviews'],
      mergedObservations: {
        professional: [
          "There may be some missed opportunities around trust-building and visitor confidence — a few additions to the site could meaningfully reduce hesitation among new visitors.",
          "The site's trust signals are fairly light, which can affect how credible the business appears to visitors who are still evaluating their options.",
          "I noticed a few gaps in the social proof and credibility signals — these tend to have an outsized impact on conversion rates.",
        ],
        casual: [
          "The site could do more to build trust with new visitors — there are a few things missing that would really help people feel comfortable reaching out.",
          "A few trust elements are missing that would make it easier for new visitors to feel confident about getting in touch.",
          "There isn't much on the site to reassure new visitors — adding a few trust signals would probably help a lot with conversions.",
        ],
        direct: [
          "Multiple trust signals missing — credibility gaps are directly reducing conversion rates.",
          "Weak social proof across the board — visitors have no third-party validation.",
        ],
        friendly: [
          "I noticed a few opportunities to build more trust with visitors — the kind of things that help people feel confident enough to reach out.",
          "The site has a solid foundation, but a few trust-building elements would go a long way toward getting more visitors to take action.",
        ],
      },
    },

    seo_marketing: {
      label: 'SEO & Online Visibility',
      primaryIssues: ['weak_seo', 'weak_local_seo', 'weak_visibility'],
      mergedObservations: {
        professional: [
          "The site already has a solid foundation, but there are a few areas where visibility and organic discoverability could likely improve.",
          "I noticed some opportunities on the SEO and marketing side that are likely limiting how many people find the site through search.",
          "There are a few targeted improvements on the visibility and search side that would likely bring in more organic traffic over time.",
        ],
        casual: [
          "The site's online visibility could be stronger — there are a few things that would help more people find it through search.",
          "A few SEO and marketing gaps are probably limiting how much organic traffic the site gets.",
          "There are some opportunities to improve online visibility that are worth looking at — the kind of changes that compound over time.",
        ],
        direct: [
          "Multiple SEO and visibility gaps — the site is leaving organic traffic on the table.",
          "Visibility and discoverability are both weak — direct impact on inbound lead flow.",
        ],
        friendly: [
          "I noticed a few areas where the site's visibility could be improved — fixing them tends to gradually bring in more traffic from people already looking for what you offer.",
          "There are some SEO and visibility opportunities here that are worth looking at — they tend to have a compounding effect over time.",
        ],
      },
    },

    ux_design: {
      label: 'Design & First Impression',
      primaryIssues: ['outdated_design', 'weak_impression', 'confusing_layout'],
      mergedObservations: {
        professional: [
          "The site's visual presentation and layout have a few areas that may be affecting first impressions and the overall user experience.",
          "I noticed the design and information architecture could both benefit from some attention — first impressions and usability tend to have a direct impact on conversion rates.",
          "There are a few design and layout improvements that would likely improve how visitors perceive and navigate the site.",
        ],
        casual: [
          "The look and feel of the site could do more for first impressions — there are a few design and layout things worth looking at.",
          "The design and layout have a few areas that might be putting people off before they've had a chance to see what you offer.",
          "A few design and usability improvements would probably make a real difference to how visitors experience the site.",
        ],
        direct: [
          "Design and layout both have issues — combined, they're likely causing early drop-offs.",
          "UX and design gaps are affecting both first impressions and usability.",
        ],
        friendly: [
          "I noticed the site's design and layout have a few things worth looking at — the kind of improvements that tend to make visitors feel more comfortable sticking around.",
          "There are some design and usability opportunities here that are usually pretty impactful once they're addressed.",
        ],
      },
    },

    ux_performance: {
      label: 'Performance & Mobile',
      primaryIssues: ['weak_mobile', 'slow_load', 'losing_mobile'],
      mergedObservations: {
        professional: [
          "The site's performance and mobile experience have some friction points that are likely affecting both user experience and conversion rates.",
          "I noticed a few performance and mobile usability issues — given how much traffic comes from mobile devices, these tend to have a meaningful impact.",
          "There are a few technical performance areas worth looking at — particularly around mobile experience and load speed.",
        ],
        casual: [
          "The site has a few performance and mobile issues that are probably costing you visitors — especially since most people browse on their phones.",
          "Load speed and mobile experience are both a bit rough, which tends to affect how many people stick around.",
          "A few performance improvements — especially on mobile — would likely have a solid impact on conversions.",
        ],
        direct: [
          "Performance and mobile both need work — combined, they're directly reducing conversions.",
          "Slow load and poor mobile UX are both conversion killers. Both need addressing.",
        ],
        friendly: [
          "I noticed the site has a few performance and mobile issues — the kind of thing that's usually pretty fixable and tends to have a noticeable impact.",
          "There are some performance improvements worth looking at, particularly on mobile — these tend to make a real difference to how many visitors stick around.",
        ],
      },
    },

  };

  if (typeof window !== 'undefined') {
    window.Outreach = window.Outreach || {};
    window.Outreach.IssueMergeGroups = ISSUE_MERGE_GROUPS;
  }

})();
