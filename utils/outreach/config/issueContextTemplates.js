/**
 * Lead Excavator — Issue Context Templates
 * utils/outreach/config/issueContextTemplates.js
 *
 * Per-issue contextual language config.
 * Used by contextualMessageBuilder.js to turn raw issue IDs
 * into naturally written, tone-aware observations.
 *
 * Each entry supports:
 *   contextualObservations  — tone-keyed arrays of full observation sentences
 *   supportingLines         — secondary sentences that can follow the observation
 *   ctaAngles               — CTA framing variations specific to this issue type
 *   avoidCombiningWith      — issue ids that produce redundant copy if paired
 *
 * Tone keys: 'professional' | 'casual' | 'direct' | 'friendly'
 * Empty tone array = available for all tones.
 *
 * To add a new issue:
 *   1. Add its id to issueDefinitions.js with category/mergeGroup/severity
 *   2. Add a matching entry here with contextualObservations etc.
 */

'use strict';

(function () {

  const ISSUE_CONTEXT_TEMPLATES = {

    // ─────────────────────────────────────────────────────────
    // UX & Performance
    // ─────────────────────────────────────────────────────────

    slow_load: {
      contextualObservations: {
        professional: [
          "The site's load time caught my attention — performance issues tend to have a direct impact on both user experience and search rankings.",
          "I noticed the page takes a little longer to load than expected, which can quietly affect bounce rates and conversions.",
        ],
        casual: [
          "The site takes a bit to load — that kind of thing can put people off before they even see what you offer.",
          "Load speed is a bit slow, which is worth looking at since people tend to bail pretty quickly on slow sites.",
        ],
        direct: [
          "Slow load time — directly raises bounce rates and hurts SEO rankings.",
          "Page performance is lagging, which costs you traffic and leads every day.",
        ],
        friendly: [
          "One thing I noticed is the site loads a bit slowly — it's a common thing that's usually straightforward to improve.",
          "The load time is a little high, and that can quietly cost you visitors before they even get a chance to look around.",
        ],
      },
      supportingLines: [
        "A one-second delay in load time can reduce conversions by roughly 7%.",
        "Most visitors expect a page to load in under 2 seconds on mobile.",
      ],
      ctaAngles: [
        "I have a few thoughts on the performance side if you'd like to hear them.",
        "Happy to share what I found and talk through how to fix it.",
      ],
      avoidCombiningWith: ['weak_mobile'],
    },

    weak_mobile: {
      contextualObservations: {
        professional: [
          "The mobile experience has a few areas that could be tightened up — with the majority of traffic coming from phones, this tends to affect conversion rates more than most issues.",
          "I noticed the site's mobile experience could use some attention, which is worth prioritising given how much traffic comes from mobile devices.",
        ],
        casual: [
          "The site's a bit rough on mobile — which matters a lot these days since most people are browsing from their phones.",
          "Looks like the mobile layout could use some work, which is pretty important when most visitors are on their phones.",
        ],
        direct: [
          "Mobile experience is weak — that's a direct conversion leak given over 60% of traffic is mobile.",
          "Mobile layout needs work, which means you're losing a significant share of your visitors.",
        ],
        friendly: [
          "I noticed the mobile version of the site has a few friction points — definitely something worth looking at since most people browse on their phones.",
          "The mobile experience could be smoother. It's one of those things that quietly affects how many people stick around and take action.",
        ],
      },
      supportingLines: [
        "Over 60% of web traffic now comes from mobile devices.",
        "Poor mobile UX is one of the top reasons visitors leave without taking action.",
      ],
      ctaAngles: [
        "I spotted a few specific things on mobile that would be relatively easy to fix.",
        "Worth a quick chat to walk through what I found on the mobile side.",
      ],
      avoidCombiningWith: ['losing_mobile', 'slow_load'],
    },

    outdated_design: {
      contextualObservations: {
        professional: [
          "The site's design aesthetic is a little dated, which can affect how visitors perceive the brand's credibility before they've even read anything.",
          "First impressions count, and the current design may be underrepresenting the quality of what you actually offer.",
        ],
        casual: [
          "The site's design looks a bit dated — it might not be giving the best first impression to new visitors.",
          "The look and feel of the site feels a bit old-school, which can make people hesitant to stick around.",
        ],
        direct: [
          "Design is dated — that affects perceived credibility and first-impression conversion.",
          "Outdated design undermines trust before visitors even read the content.",
        ],
        friendly: [
          "The site has a great foundation, but the design feels a little older — a refresh could do a lot for how people perceive the brand.",
          "I noticed the design could use a bit of a refresh. A more modern look often makes a big difference to how visitors feel about the business.",
        ],
      },
      supportingLines: [
        "Visitors form an opinion about a site within the first few seconds.",
        "A modern design signals professionalism and builds trust before the visitor reads a word.",
      ],
      ctaAngles: [
        "Happy to share some specific ideas about what a refresh could look like.",
        "I could put together a few thoughts on the visual direction if that would be useful.",
      ],
      avoidCombiningWith: ['feels_outdated', 'weak_impression'],
    },

    confusing_layout: {
      contextualObservations: {
        professional: [
          "The site's navigation and layout have a few areas that may be creating friction in the visitor journey.",
          "I noticed the information hierarchy could be simplified — when visitors have to work to find what they need, most of them won't bother.",
        ],
        casual: [
          "The layout is a bit confusing to navigate, which can make people give up before they find what they're looking for.",
          "It takes a bit of effort to find things on the site — that kind of friction tends to cost you leads.",
        ],
        direct: [
          "Layout is confusing — visitors are dropping off before they reach the conversion point.",
          "Navigation needs work. Unclear layout = higher bounce rate.",
        ],
        friendly: [
          "The site could be a bit easier to navigate — small layout improvements can make a real difference to how people experience it.",
          "I noticed the layout has a few areas where it's not totally clear where to go next — that's usually a pretty fixable thing.",
        ],
      },
      supportingLines: [
        "Clear navigation directly reduces bounce rates and increases time on site.",
        "Visitors who can't find what they need quickly will leave — and usually won't come back.",
      ],
      ctaAngles: [
        "I have a few thoughts on simplifying the structure if you're open to hearing them.",
        "Happy to walk through the specific layout issues I noticed.",
      ],
      avoidCombiningWith: [],
    },

    weak_impression: {
      contextualObservations: {
        professional: [
          "The site's above-the-fold content may not be communicating the value proposition as clearly as it could — that first impression tends to determine whether visitors stay or go.",
          "I noticed the site's opening section leaves a bit of room to better capture attention and communicate what you do.",
        ],
        casual: [
          "The first thing visitors see doesn't quite grab attention — it might be worth looking at how that first impression lands.",
          "The homepage opening doesn't immediately tell people what you offer, which can lose them pretty quickly.",
        ],
        direct: [
          "Weak first impression — visitors aren't getting a clear enough value prop in the first few seconds.",
          "Opening section undersells the offer. Most visitors decide whether to stay within seconds.",
        ],
        friendly: [
          "The first impression when you land on the site could be a bit stronger — it's often the biggest lever for getting visitors to stick around.",
          "I noticed the homepage could do more in those first few seconds to pull people in and show them why they're in the right place.",
        ],
      },
      supportingLines: [
        "Most visitors decide whether to stay within 5–8 seconds of landing.",
        "A stronger above-the-fold section can meaningfully reduce bounce rates.",
      ],
      ctaAngles: [
        "I have some specific ideas about what could work better up top.",
        "Happy to share what I think could improve the opening section.",
      ],
      avoidCombiningWith: ['outdated_design', 'feels_outdated'],
    },

    no_clear_offer: {
      contextualObservations: {
        professional: [
          "The site's core offer isn't immediately obvious to a first-time visitor, which tends to result in higher drop-off before conversion.",
          "I noticed it takes a bit of effort to understand exactly what's being offered — which can be costly when visitors arrive with intent but leave without clarity.",
        ],
        casual: [
          "It's not super obvious what the site is offering right away — that kind of ambiguity tends to lose people quickly.",
          "Visitors can't immediately tell what you do or what to do next, which usually means they leave.",
        ],
        direct: [
          "No clear offer visible — visitors don't know what they're signing up for or why they should act.",
          "Value proposition is unclear. Without a clear offer, conversion rates suffer.",
        ],
        friendly: [
          "One thing I noticed is the site's main offer isn't super clear right away — making that more obvious upfront usually helps a lot with conversions.",
          "It took me a moment to understand exactly what was on offer — worth thinking about how to make that clearer for new visitors.",
        ],
      },
      supportingLines: [
        "A clear, specific offer above the fold is one of the highest-leverage conversion improvements.",
        "Visitors should understand what you do and why it matters to them within a few seconds.",
      ],
      ctaAngles: [
        "Happy to share some thoughts on how to sharpen the core messaging.",
        "I have a few ideas on how to make the offer pop more immediately.",
      ],
      avoidCombiningWith: ['weak_impression'],
    },

    weak_branding: {
      contextualObservations: {
        professional: [
          "The site's branding feels a little inconsistent, which can subtly affect how professional and trustworthy the business appears to new visitors.",
          "I noticed the visual identity doesn't fully reflect the quality of the work — stronger branding tends to increase trust and conversion rates.",
        ],
        casual: [
          "The branding feels a bit inconsistent — it might not be giving people the right impression of how good the business actually is.",
          "The visual identity could be a bit more polished, which would help the site feel more credible to new visitors.",
        ],
        direct: [
          "Branding is weak — inconsistent identity undermines perceived credibility.",
          "Visual branding doesn't match the quality of the service, which hurts trust.",
        ],
        friendly: [
          "The branding has some room to grow — a more consistent visual identity usually makes a real difference to how visitors perceive the business.",
          "I noticed the branding could be a bit more cohesive, which tends to help people feel more confident about reaching out.",
        ],
      },
      supportingLines: [
        "Consistent branding builds recognition and trust — two of the most important conversion factors.",
      ],
      ctaAngles: [
        "I have a few thoughts on the brand presentation if you're open to it.",
        "Happy to share what I noticed on the branding side.",
      ],
      avoidCombiningWith: ['outdated_design'],
    },

    weak_cta: {
      contextualObservations: {
        professional: [
          "The calls-to-action on the site could be more prominent — without a clear next step, visitors often leave even when they have intent.",
          "I noticed the site's conversion prompts aren't as visible or action-oriented as they could be, which tends to affect inquiry rates.",
        ],
        casual: [
          "It's not super clear what visitors are supposed to do next — stronger CTAs would probably help a lot with getting people to reach out.",
          "The site doesn't make it totally obvious what the next step is, which means a lot of interested people probably leave without doing anything.",
        ],
        direct: [
          "CTAs are too weak — visitors don't have a clear path to convert.",
          "No strong call-to-action means interested visitors have nowhere to go.",
        ],
        friendly: [
          "I noticed the site's calls-to-action could be a bit more compelling — it's one of the easiest ways to get more leads from existing traffic.",
          "The next step for visitors isn't super clear right now. Making it more obvious what to do tends to lift inquiry rates pretty noticeably.",
        ],
      },
      supportingLines: [
        "A well-placed, specific CTA is consistently one of the highest-ROI conversion improvements.",
        "Visitors who want to take action need a clear, visible prompt — otherwise most won't.",
      ],
      ctaAngles: [
        "I have some thoughts on how to make the conversion path clearer.",
        "Happy to share what I'd suggest on the CTA side.",
      ],
      avoidCombiningWith: ['no_lead_capture', 'missing_form'],
    },

    hard_to_contact: {
      contextualObservations: {
        professional: [
          "The site makes it more difficult than it should be for visitors to get in touch — friction at the contact stage tends to result in lost leads.",
          "I noticed contact options aren't easy to find, which is worth fixing since reducing that friction at the last step can meaningfully improve conversion rates.",
        ],
        casual: [
          "It's harder than it should be to figure out how to contact you — which probably means some people give up before they reach out.",
          "Finding contact info takes a bit of digging, and that extra friction costs you leads that were otherwise ready to convert.",
        ],
        direct: [
          "Hard to contact — friction at the final step means you're losing leads who were ready to convert.",
          "Contact path is unclear. Every extra click or search costs you a potential customer.",
        ],
        friendly: [
          "I noticed it's not super easy to figure out how to get in touch — making that more accessible would probably bring in a few more inquiries.",
          "Getting in contact takes a bit more effort than it should. Small changes here tend to make a noticeable difference in how many people actually reach out.",
        ],
      },
      supportingLines: [
        "Making contact frictionless is one of the simplest and most impactful conversion improvements.",
      ],
      ctaAngles: [
        "Happy to share what I'd suggest on making the contact path clearer.",
        "I have a few quick ideas on how to reduce that friction.",
      ],
      avoidCombiningWith: ['missing_form'],
    },

    feels_outdated: {
      contextualObservations: {
        professional: [
          "The overall feel of the site is slightly dated, which can affect first impressions before visitors have had a chance to evaluate the actual offer.",
          "I noticed the site's presentation could be refreshed — the current aesthetic may not be fully reflecting the quality of the business.",
        ],
        casual: [
          "The site has a bit of an older feel to it, which can give people the wrong impression before they've even had a chance to see what you offer.",
          "Visually the site feels a bit behind the times — worth a look since it can affect how people perceive the business.",
        ],
        direct: [
          "Site feels outdated — that affects perceived credibility before visitors read anything.",
          "Visual presentation is dated, which undermines trust from the first second.",
        ],
        friendly: [
          "The site has a solid foundation, but the overall feel is a bit dated — a refresh could really lift how visitors perceive the brand.",
          "I noticed the site feels a little older visually. That's usually pretty straightforward to address and can make a real difference.",
        ],
      },
      supportingLines: [
        "A modern, well-maintained appearance signals that a business is active and professional.",
      ],
      ctaAngles: [
        "Happy to share some thoughts on what a visual refresh could look like.",
      ],
      avoidCombiningWith: ['outdated_design', 'weak_impression'],
    },

    // ─────────────────────────────────────────────────────────
    // Conversions & Leads
    // ─────────────────────────────────────────────────────────

    no_lead_capture: {
      contextualObservations: {
        professional: [
          "There doesn't appear to be a lead capture mechanism in place — which means visitors who are interested but not quite ready to buy have no way to stay connected.",
          "I noticed the site isn't capturing visitor information, which tends to mean most of your traffic goes to waste.",
        ],
        casual: [
          "The site isn't collecting leads in any way, which means you're missing out on a lot of people who are interested but not ready to buy yet.",
          "There's no way for visitors to leave their details — which means once they leave, they're probably gone for good.",
        ],
        direct: [
          "No lead capture — every visitor who leaves without buying is lost forever.",
          "No mechanism to capture visitor interest means the majority of traffic doesn't convert to anything.",
        ],
        friendly: [
          "I noticed the site doesn't have a way to capture leads, which means you're probably missing out on a lot of people who were interested but not quite ready to reach out.",
          "There's no lead capture in place — which is one of those things that can make a big difference once it's set up.",
        ],
      },
      supportingLines: [
        "Most visitors aren't ready to buy on their first visit — a lead capture gives you a second chance.",
        "Email lists consistently deliver the highest ROI of any marketing channel.",
      ],
      ctaAngles: [
        "I have a few thoughts on what a simple lead capture setup could look like.",
        "Happy to share what I'd suggest for capturing visitor interest.",
      ],
      avoidCombiningWith: ['missing_form', 'no_email_collect'],
    },

    missing_form: {
      contextualObservations: {
        professional: [
          "I noticed there's no contact form on the site — which adds unnecessary friction at the point where visitors are most likely to convert.",
          "The absence of a contact form means potential customers have to work harder to reach out, which tends to reduce inquiry rates.",
        ],
        casual: [
          "There's no contact form, which makes it a bit harder for people to get in touch without picking up the phone or digging for an email address.",
          "No contact form means visitors have to make more effort to reach out — and a lot of them won't bother.",
        ],
        direct: [
          "No contact form — too much friction at the conversion point.",
          "Missing contact form means you're losing inquiries from visitors who won't make the extra effort to reach out another way.",
        ],
        friendly: [
          "There's no contact form on the site, which can be a small but meaningful barrier for people who want to get in touch.",
          "I noticed there's no form for visitors to fill out — adding one tends to bring in more inquiries pretty quickly.",
        ],
      },
      supportingLines: [
        "Contact forms reduce friction and consistently increase inquiry rates.",
      ],
      ctaAngles: [
        "Happy to talk through what a simple form setup could look like.",
      ],
      avoidCombiningWith: ['hard_to_contact', 'no_lead_capture'],
    },

    no_email_collect: {
      contextualObservations: {
        professional: [
          "The site isn't collecting email addresses, which means there's no channel to re-engage visitors after they leave.",
          "Without email collection in place, the business is leaving one of the highest-ROI marketing channels entirely untapped.",
        ],
        casual: [
          "There's no way for visitors to leave their email, which means you're missing a really effective way to stay in touch and drive repeat business.",
          "No email capture means you're missing out on being able to follow up with people who were interested but not ready to buy.",
        ],
        direct: [
          "No email collection — that's a significant missed opportunity for repeat engagement.",
          "No email list means no re-engagement channel for visitors who weren't ready to convert immediately.",
        ],
        friendly: [
          "I noticed the site isn't collecting emails — which is one of those things that can have a really solid payoff once it's in place.",
          "There's no email capture on the site, which is worth adding since it's one of the most cost-effective ways to nurture leads over time.",
        ],
      },
      supportingLines: [
        "Email marketing has an average ROI of around 4,200% — among the highest of any channel.",
      ],
      ctaAngles: [
        "I have a few ideas on simple ways to add email capture without being intrusive.",
      ],
      avoidCombiningWith: ['no_lead_capture'],
    },

    weak_conversion: {
      contextualObservations: {
        professional: [
          "I noticed a few friction points in the customer journey that may be reducing conversions — small adjustments to the flow can often have a meaningful impact.",
          "The conversion path has a couple of areas that could be streamlined to better guide visitors toward taking action.",
        ],
        casual: [
          "There are a few things in the way between a visitor arriving and actually reaching out or buying — smoothing those out would probably help a lot.",
          "The path from visiting the site to actually doing something feels a bit bumpy — a few changes there would likely improve how many people convert.",
        ],
        direct: [
          "Weak conversion flow — visitors are dropping off before they reach the conversion point.",
          "The customer journey has friction. Removing it is typically a high-ROI fix.",
        ],
        friendly: [
          "I noticed a few small friction points in the conversion flow — the kind of thing that's pretty easy to address once you know what to look for.",
          "There are a couple of places in the customer journey where people are likely dropping off. Worth looking at — these kinds of fixes tend to have a noticeable impact.",
        ],
      },
      supportingLines: [
        "Even small reductions in friction at key conversion points can significantly lift inquiry and purchase rates.",
      ],
      ctaAngles: [
        "Happy to walk through the specific friction points I noticed.",
        "I have a few thoughts on what's causing the drop-off if you'd like to hear them.",
      ],
      avoidCombiningWith: ['weak_cta', 'missing_form'],
    },

    no_urgency: {
      contextualObservations: {
        professional: [
          "The site's messaging doesn't currently convey a strong reason to act now, which tends to increase the number of visitors who leave with intent to 'come back later' — and don't.",
          "I noticed there's no urgency element in the offer, which can reduce the number of visitors who take immediate action.",
        ],
        casual: [
          "There's nothing really nudging visitors to take action now rather than later — which usually means a lot of them just leave and don't come back.",
          "The site doesn't give people a strong reason to reach out today rather than putting it off.",
        ],
        direct: [
          "No urgency in the offer — visitors have no compelling reason to act now.",
          "Missing urgency element means lower immediate conversion rates.",
        ],
        friendly: [
          "I noticed the site doesn't have much pushing visitors to take action right away — adding a bit of urgency can make a real difference to how many people follow through.",
        ],
      },
      supportingLines: [
        "Urgency is one of the most effective psychological triggers for driving action.",
      ],
      ctaAngles: [
        "Happy to share a few low-pressure ways to introduce urgency into the messaging.",
      ],
      avoidCombiningWith: [],
    },

    missing_testimonials: {
      contextualObservations: {
        professional: [
          "There may be some missed opportunities around trust-building — specifically, the site doesn't currently feature testimonials, which are one of the most effective conversion elements for new visitors.",
          "I noticed the site isn't showcasing social proof in the form of testimonials, which tends to be one of the first things new visitors look for.",
        ],
        casual: [
          "The site doesn't have any testimonials, which is usually one of the first things people look for when they're deciding whether to reach out.",
          "There are no customer reviews or testimonials — adding some tends to make a pretty big difference to how confident new visitors feel.",
        ],
        direct: [
          "No testimonials — social proof is one of the top conversion drivers, and it's missing.",
          "Missing testimonials means visitors have no way to verify the business's track record before deciding to contact.",
        ],
        friendly: [
          "I noticed there are no testimonials on the site — that kind of social proof usually does a lot to help people feel comfortable reaching out.",
          "Adding some testimonials would probably make a real difference — it's the kind of thing new visitors look for when they're on the fence.",
        ],
      },
      supportingLines: [
        "88% of consumers trust online reviews as much as personal recommendations.",
        "Social proof is consistently one of the highest-impact elements for first-time visitor conversion.",
      ],
      ctaAngles: [
        "Happy to share some thoughts on how to present social proof effectively.",
        "I have a few ideas on how to showcase your existing clients' feedback.",
      ],
      avoidCombiningWith: ['missing_reviews', 'weak_trust'],
    },

    missing_reviews: {
      contextualObservations: {
        professional: [
          "The site doesn't currently feature customer reviews, which can affect how credible the business appears to visitors who are evaluating their options.",
          "I noticed there are no visible reviews — which is often a deciding factor for first-time visitors.",
        ],
        casual: [
          "There are no reviews showing on the site, which makes it harder for new visitors to feel confident about getting in touch.",
          "No customer reviews visible — that's usually one of the first things people want to see.",
        ],
        direct: [
          "No reviews visible — credibility suffers without social proof.",
          "Missing reviews mean visitors have no third-party validation before deciding to reach out.",
        ],
        friendly: [
          "I noticed there aren't any reviews on the site — that's usually one of the things that helps new visitors feel confident enough to reach out.",
        ],
      },
      supportingLines: [
        "Reviews are one of the key trust signals that first-time visitors look for before making a decision.",
      ],
      ctaAngles: [
        "Happy to share a few thoughts on how to build and display social proof effectively.",
      ],
      avoidCombiningWith: ['missing_testimonials', 'weak_trust'],
    },

    weak_trust: {
      contextualObservations: {
        professional: [
          "There may be some missed opportunities around trust-building and visitor confidence — a few additions to the site could go a long way toward reducing hesitation.",
          "The site's trust signals are a bit light, which can affect conversion rates among visitors who are still evaluating their options.",
        ],
        casual: [
          "The site could do more to build trust with new visitors — there are a few things missing that would really help people feel comfortable reaching out.",
          "There isn't much on the site to reassure new visitors — adding a few trust elements would probably help a lot with conversions.",
        ],
        direct: [
          "Weak trust signals — visitors have little reason to feel confident about reaching out.",
          "Trust elements are missing, which directly affects conversion rates among undecided visitors.",
        ],
        friendly: [
          "I noticed the site could use a few more trust signals — the kind of things that help new visitors feel comfortable and confident about reaching out.",
          "There are a few opportunities to build more trust with visitors — small additions that tend to make a real difference to how many people actually follow through.",
        ],
      },
      supportingLines: [
        "Trust is one of the most critical factors in a visitor's decision to convert.",
      ],
      ctaAngles: [
        "Happy to share some specific trust-building elements that tend to work well.",
      ],
      avoidCombiningWith: ['missing_testimonials', 'missing_reviews'],
    },

    weak_pricing: {
      contextualObservations: {
        professional: [
          "The pricing presentation could be clearer — visitors who can't easily understand what they're committing to tend to drop off rather than ask.",
          "I noticed the pricing section may be creating some uncertainty, which is worth looking at since pricing clarity tends to correlate with inquiry rate.",
        ],
        casual: [
          "The pricing is a bit vague, which can put people off — most visitors would rather know roughly what to expect before they reach out.",
          "It's not totally clear what things cost, which tends to make people hesitate before getting in touch.",
        ],
        direct: [
          "Pricing is unclear — that creates hesitation and reduces inquiry rates.",
          "Weak pricing presentation means visitors don't know what they're committing to.",
        ],
        friendly: [
          "The pricing section could be a bit clearer — people tend to feel more comfortable reaching out when they have a rough idea of what to expect.",
        ],
      },
      supportingLines: [
        "Pricing clarity reduces hesitation and tends to increase qualified inquiry rates.",
      ],
      ctaAngles: [
        "Happy to share some thoughts on how to present pricing in a way that encourages rather than deters.",
      ],
      avoidCombiningWith: [],
    },

    losing_mobile: {
      contextualObservations: {
        professional: [
          "I noticed the mobile experience has some friction points that are likely affecting conversion rates — given that mobile now accounts for the majority of web traffic, this is worth prioritising.",
          "The site may be losing mobile conversions due to a few usability issues on smaller screens.",
        ],
        casual: [
          "The site seems to be losing people on mobile — which is a big deal since most people are browsing on their phones these days.",
          "Mobile visitors seem to be hitting a few snags that probably cost you leads.",
        ],
        direct: [
          "Losing mobile conversions — UX friction on mobile is directly reducing inquiry rates.",
          "Mobile experience is costing you leads. Most of your traffic is on phones.",
        ],
        friendly: [
          "I noticed the mobile experience has a few issues that are probably turning visitors away — definitely worth looking at since so much traffic comes from phones.",
        ],
      },
      supportingLines: [
        "Mobile traffic typically accounts for 55–65% of all web visits.",
      ],
      ctaAngles: [
        "Happy to walk through the specific mobile issues I found.",
      ],
      avoidCombiningWith: ['weak_mobile'],
    },

    // ─────────────────────────────────────────────────────────
    // SEO & Marketing
    // ─────────────────────────────────────────────────────────

    weak_seo: {
      contextualObservations: {
        professional: [
          "The site has some SEO gaps that are likely limiting visibility in organic search — there are a few targeted improvements that could make a meaningful difference.",
          "I noticed a few areas where the site's search visibility could be improved — on-page SEO has some room for optimisation.",
        ],
        casual: [
          "The site's SEO looks like it could use some work — which probably means you're missing out on a fair amount of organic traffic.",
          "There are some SEO gaps that are likely costing you traffic from Google.",
        ],
        direct: [
          "Weak SEO — the site is leaving organic traffic and visibility on the table.",
          "SEO gaps mean lower rankings, less traffic, and fewer organic leads.",
        ],
        friendly: [
          "I noticed the SEO has a few areas that could be improved — fixing them tends to bring in more organic traffic over time.",
          "There are a few SEO opportunities I noticed that would be worth looking at — the kind of changes that can meaningfully improve search visibility.",
        ],
      },
      supportingLines: [
        "Organic search typically drives the highest-quality traffic of any channel.",
        "On-page SEO improvements can show results relatively quickly.",
      ],
      ctaAngles: [
        "Happy to share the specific SEO issues I flagged.",
        "I have a few concrete suggestions on the SEO side if you're interested.",
      ],
      avoidCombiningWith: ['weak_local_seo', 'weak_visibility'],
    },

    no_meta_pixel: {
      contextualObservations: {
        professional: [
          "The Meta Pixel isn't installed, which means any retargeting or paid social campaigns won't be able to target previous visitors.",
          "I noticed there's no Meta Pixel in place — without it, paid social advertising and retargeting aren't optimised.",
        ],
        casual: [
          "No Meta Pixel installed — which means you can't retarget visitors with ads or track where conversions are coming from on Facebook/Instagram.",
          "The Meta Pixel is missing, so any social media ads won't be able to properly track or target the right people.",
        ],
        direct: [
          "No Meta Pixel — paid social and retargeting can't function properly without it.",
          "Missing Meta Pixel means ad spend is being wasted on untargeted audiences.",
        ],
        friendly: [
          "I noticed the Meta Pixel isn't set up, which is worth adding if you're running or planning to run any social media ads.",
        ],
      },
      supportingLines: [
        "The Meta Pixel is essential for tracking conversions and running effective retargeting campaigns.",
      ],
      ctaAngles: [
        "Easy to set up — happy to walk you through it.",
      ],
      avoidCombiningWith: ['no_ga'],
    },

    no_ga: {
      contextualObservations: {
        professional: [
          "Google Analytics isn't installed, which means there's no data on where visitors come from, what they do, or where they drop off.",
          "I noticed there's no analytics tracking in place — without it, it's very difficult to make informed decisions about what to improve.",
        ],
        casual: [
          "There's no Google Analytics set up, so you're basically flying blind on how visitors are using the site.",
          "No analytics tracking means you don't know where visitors are coming from or what they're doing on the site.",
        ],
        direct: [
          "No Google Analytics — no data means no informed decisions about what to improve.",
          "Missing analytics means you can't measure what's working or where visitors are dropping off.",
        ],
        friendly: [
          "I noticed there's no analytics set up on the site — which makes it pretty hard to understand how visitors are behaving. Worth adding as a first step.",
        ],
      },
      supportingLines: [
        "Analytics is the foundation of any data-driven improvement strategy.",
      ],
      ctaAngles: [
        "Happy to help get this set up — it's a relatively quick win.",
      ],
      avoidCombiningWith: ['no_meta_pixel'],
    },

    weak_social: {
      contextualObservations: {
        professional: [
          "The business's social media presence appears limited, which can affect brand credibility and reduce traffic from social channels.",
          "I noticed the social media presence is fairly minimal — which tends to reduce the brand's overall visibility and trust signals.",
        ],
        casual: [
          "The social media presence looks a bit thin — which can make the brand seem less established to people who are checking you out.",
          "Social presence is pretty light, which limits brand visibility and makes it harder to build trust with new visitors.",
        ],
        direct: [
          "Weak social presence — reduced brand visibility and credibility.",
          "Minimal social media activity means less reach and lower trust for new visitors.",
        ],
        friendly: [
          "I noticed the social media side is a bit quiet — building that up tends to help a lot with visibility and showing potential customers that you're active.",
        ],
      },
      supportingLines: [
        "An active social presence builds brand recognition and trust before visitors even reach the website.",
      ],
      ctaAngles: [
        "Happy to share some thoughts on a simple social media approach that wouldn't take much time.",
      ],
      avoidCombiningWith: ['inactive_instagram'],
    },

    inactive_instagram: {
      contextualObservations: {
        professional: [
          "The Instagram account appears to be inactive, which can send a mixed signal to visitors who check social channels as part of their evaluation process.",
          "I noticed the Instagram presence has gone quiet — for many customers, an inactive account raises doubts about whether the business is still operating actively.",
        ],
        casual: [
          "The Instagram account hasn't posted in a while, which can make the business look a bit inactive to people who check social before reaching out.",
          "Instagram looks pretty quiet — which can put people off if they check social as part of deciding whether to contact you.",
        ],
        direct: [
          "Inactive Instagram — creates doubt about brand activity and professionalism.",
          "Dormant Instagram account sends the wrong signal to visitors checking social proof.",
        ],
        friendly: [
          "I noticed Instagram has been quiet for a bit — even occasional posts can make a big difference to how active and credible the brand appears.",
        ],
      },
      supportingLines: [
        "Social media activity is often one of the first things potential customers check before reaching out.",
      ],
      ctaAngles: [
        "Happy to share a simple posting approach that wouldn't take much time.",
      ],
      avoidCombiningWith: ['weak_social'],
    },

    weak_local_seo: {
      contextualObservations: {
        professional: [
          "The site's local SEO signals appear to be underdeveloped, which likely means the business isn't showing up for relevant local searches.",
          "I noticed a few gaps on the local SEO side — optimising these tends to have a meaningful impact on local search visibility and foot traffic.",
        ],
        casual: [
          "The local SEO looks like it could use some work — which probably means you're missing out on people searching for exactly what you offer in your area.",
          "Local search visibility seems limited, which is worth looking at since people nearby are searching for what you do.",
        ],
        direct: [
          "Weak local SEO — you're not showing up for local searches where buyers are actively looking.",
          "Local search visibility is low, meaning you're losing leads to competitors who rank above you.",
        ],
        friendly: [
          "I noticed the local SEO could be stronger — it's the kind of thing that can really improve how many local customers find you.",
          "There are a few local SEO improvements that would likely bring in more visitors from your area who are already looking for what you offer.",
        ],
      },
      supportingLines: [
        "46% of all Google searches have local intent.",
        "Local SEO improvements tend to show results faster than broader SEO work.",
      ],
      ctaAngles: [
        "Happy to share the specific local SEO gaps I noticed.",
        "I have a few targeted suggestions on the local SEO side.",
      ],
      avoidCombiningWith: ['weak_seo'],
    },

    missing_g_reviews: {
      contextualObservations: {
        professional: [
          "The business's Google review count is low, which can affect how it ranks in local search results and how credible it appears to potential customers.",
          "I noticed the Google reviews presence is fairly light — which affects both local SEO and the trust signals that new visitors rely on.",
        ],
        casual: [
          "Not many Google reviews showing, which can make the business harder to find and less convincing to people who are comparing their options.",
          "The Google reviews are a bit thin — which affects both how you rank and how trustworthy you look to people checking you out.",
        ],
        direct: [
          "Few Google reviews — lower local search ranking and weaker trust signals.",
          "Missing Google reviews hurts both visibility and credibility.",
        ],
        friendly: [
          "I noticed the Google reviews could use a boost — that kind of social proof makes a real difference to both rankings and how confident new customers feel.",
        ],
      },
      supportingLines: [
        "Google reviews are a direct local ranking factor as well as a key trust signal.",
      ],
      ctaAngles: [
        "Happy to share a simple approach to building up Google reviews.",
      ],
      avoidCombiningWith: ['missing_reviews'],
    },

    weak_brand_pos: {
      contextualObservations: {
        professional: [
          "The brand's positioning isn't clearly differentiated, which can make it harder to stand out in a competitive market.",
          "I noticed the brand messaging doesn't strongly articulate what makes the business different — clearer positioning tends to improve both conversion rates and perceived value.",
        ],
        casual: [
          "It's not super clear what makes the business stand out from competitors — which can make it harder for visitors to choose you.",
          "The brand positioning is a bit vague — making it clearer why you're different would probably help convert more visitors.",
        ],
        direct: [
          "Weak brand positioning — no clear differentiation from competitors.",
          "Brand messaging doesn't explain why to choose you over alternatives.",
        ],
        friendly: [
          "I noticed the brand's unique angle isn't super clear on the site — sharpening that tends to make a big difference to how visitors perceive the value.",
        ],
      },
      supportingLines: [
        "Clear brand differentiation is one of the most effective ways to improve conversion rates in competitive markets.",
      ],
      ctaAngles: [
        "Happy to share some thoughts on how to sharpen the brand positioning.",
      ],
      avoidCombiningWith: ['weak_branding'],
    },

    no_email_marketing: {
      contextualObservations: {
        professional: [
          "There doesn't appear to be an email marketing system in place — which means the business isn't leveraging one of the highest-ROI channels for repeat engagement and lead nurturing.",
          "I noticed there's no email marketing infrastructure, which represents a meaningful missed opportunity for ongoing engagement with leads and past customers.",
        ],
        casual: [
          "No email marketing in place — which is one of the most cost-effective ways to stay in touch with people and drive repeat business.",
          "There's no email marketing set up, which means you're missing out on a pretty powerful channel for bringing leads back.",
        ],
        direct: [
          "No email marketing — highest-ROI channel is completely untapped.",
          "Missing email marketing means no system for nurturing leads or driving repeat business.",
        ],
        friendly: [
          "I noticed email marketing isn't set up yet — it's one of those things that tends to have a really solid payoff once it's in place.",
        ],
      },
      supportingLines: [
        "Email marketing has one of the highest ROIs of any digital channel.",
      ],
      ctaAngles: [
        "Happy to share some thoughts on a simple email marketing setup.",
      ],
      avoidCombiningWith: ['no_email_collect'],
    },

    weak_visibility: {
      contextualObservations: {
        professional: [
          "The site's overall online visibility appears limited — there are a few areas where discoverability could be meaningfully improved.",
          "I noticed the site isn't as visible online as it could be, which is likely affecting the volume of inbound traffic.",
        ],
        casual: [
          "The site doesn't seem to have great online visibility, which probably means a lot of potential customers are finding competitors instead.",
          "Online visibility is a bit limited — which means you're probably missing out on a fair amount of potential inbound traffic.",
        ],
        direct: [
          "Weak online visibility — the site is hard to find, which limits inbound lead flow.",
          "Low visibility means potential customers are finding competitors instead of you.",
        ],
        friendly: [
          "I noticed the site's online visibility could be stronger — there are a few things that would likely bring in more traffic from people looking for what you offer.",
        ],
      },
      supportingLines: [
        "Improving visibility is typically one of the highest-leverage improvements for sustainable lead generation.",
      ],
      ctaAngles: [
        "Happy to share what I found on the visibility side.",
        "I have a few targeted suggestions that could improve discoverability.",
      ],
      avoidCombiningWith: ['weak_seo', 'weak_local_seo'],
    },

  };

  if (typeof window !== 'undefined') {
    window.Outreach = window.Outreach || {};
    window.Outreach.IssueContextTemplates = ISSUE_CONTEXT_TEMPLATES;
  }

})();
