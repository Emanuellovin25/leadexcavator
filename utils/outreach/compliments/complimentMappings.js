/**
 * Lead Excavator — Compliment Mappings
 * utils/outreach/compliments/complimentMappings.js
 *
 * Compliment templates keyed by signal id.
 * Each entry maps to four tone variations + optional supporting lines.
 *
 * Rules for writing compliments:
 *   ✓ Short, natural, confident
 *   ✓ Observable facts — nothing unverifiable
 *   ✓ Understated praise — not hype
 *   ✗ No exaggerated adjectives (amazing, incredible, outstanding)
 *   ✗ No business-success claims
 *   ✗ No AI-sounding phrasing
 *
 * Mapping shape:
 *   [signalId]: {
 *     compliments: {
 *       professional: string[],
 *       casual:       string[],
 *       direct:       string[],
 *       friendly:     string[],
 *     },
 *     supportingLines: string[],   // optional follow-up sentence (used ~50% of time)
 *   }
 *
 * Registered at: window.Outreach.ComplimentMappings
 */

'use strict';

(function () {

  const COMPLIMENT_MAPPINGS = {

    // ── VISUAL ────────────────────────────────────────────────

    clean_layout: {
      compliments: {
        professional: [
          "The layout feels clean and well-considered — easier to read than most.",
          "There's a clarity to the layout that communicates care.",
          "The page structure is uncluttered, which works in your favour.",
        ],
        casual: [
          "The layout's clean — easy to take in without overthinking.",
          "Solid, clean layout. Doesn't feel cluttered at all.",
          "The page feels easy to read straight away.",
        ],
        direct: [
          "Clean layout. The page communicates clearly.",
          "The structure is easy to read — not a lot of noise.",
          "Uncluttered layout — straightforward to navigate.",
        ],
        friendly: [
          "Love how clean the layout feels — nothing feels cramped or busy!",
          "The page is so easy to read — the layout does a lot of heavy lifting.",
          "The clean layout really helps things land well.",
        ],
      },
      supportingLines: [
        "That kind of first impression matters more than most people realise.",
        "It's the kind of thing that keeps visitors reading instead of bouncing.",
      ],
    },

    strong_hero: {
      compliments: {
        professional: [
          "The hero section makes a strong first impression — the message lands quickly.",
          "The opening section communicates the core offer clearly.",
          "The site leads well — the hero makes the value proposition easy to grasp.",
        ],
        casual: [
          "The top of the page does a good job — grabs attention and explains what you do.",
          "Nice opening — it's clear what you're about before you even scroll.",
          "The hero section nails the first impression.",
        ],
        direct: [
          "Strong opening section — the offer is clear from the first look.",
          "The hero communicates well. No ambiguity about what the business does.",
          "The top of the page does its job — clear and direct.",
        ],
        friendly: [
          "The hero section is really well done — you know exactly what's on offer immediately!",
          "The opening of the site makes such a strong impression!",
          "Loved the hero section — it grabs you straight away.",
        ],
      },
      supportingLines: [
        "Most visitors decide whether to stay in the first few seconds — yours gives them a good reason.",
        "It sets the right tone for the rest of the page.",
      ],
    },

    professional_imagery: {
      compliments: {
        professional: [
          "The imagery on the site is well-chosen and gives a polished feel.",
          "The visuals support the brand well — nothing feels out of place.",
          "The imagery feels purposeful rather than decorative.",
        ],
        casual: [
          "The images on the site look good — they fit the brand well.",
          "Good use of visuals — they add to the feel rather than distract from it.",
          "The imagery feels considered, not just thrown in.",
        ],
        direct: [
          "Good imagery choices — they support the messaging, not compete with it.",
          "The visuals look intentional, which helps with overall credibility.",
          "The imagery fits the brand — it's not just placeholder stuff.",
        ],
        friendly: [
          "The visuals look great and really suit the brand!",
          "Love the imagery — it gives the site a really polished, professional feel.",
          "The photos/images really pull the whole look together.",
        ],
      },
      supportingLines: [
        "It makes a difference when the visuals feel like they belong.",
      ],
    },

    premium_typography: {
      compliments: {
        professional: [
          "The typography is a nice touch — it gives the site a more refined feel.",
          "The font choices add a layer of polish that's easy to overlook but hard to miss.",
          "The typeface works well — readable and on-brand.",
        ],
        casual: [
          "The fonts look great — a small thing that makes a big difference.",
          "Nice font choices — they give the page a more premium feel.",
          "The typography feels intentional, not default.",
        ],
        direct: [
          "Good font choices — they give the site a more polished look.",
          "The typography lifts the overall presentation noticeably.",
          "The typeface choice works well for the brand.",
        ],
        friendly: [
          "The font choices are so nice — they give the whole site a premium, intentional feel!",
          "The typography really elevates the overall design.",
          "The fonts look great — they give the site a lot of personality!",
        ],
      },
      supportingLines: [
        "It's one of those things visitors notice without realising they're noticing it.",
      ],
    },

    strong_visual_hierarchy: {
      compliments: {
        professional: [
          "The visual hierarchy is clear — content flows in an order that makes sense.",
          "The structure is much easier to follow than most sites in the niche.",
          "Information is well-ordered, which makes the page easy to skim.",
        ],
        casual: [
          "The page flows well — you're naturally drawn through the content.",
          "The structure makes it easy to find what you're looking for.",
          "It flows better than a lot of similar sites.",
        ],
        direct: [
          "Clear hierarchy — the page guides attention effectively.",
          "The content order makes sense and it's easy to follow.",
          "Strong structure. You can skim the page and still get the message.",
        ],
        friendly: [
          "The page just flows so well — I naturally read through everything!",
          "The structure makes things really easy to follow and take in.",
          "It's laid out so logically — you really think about how visitors navigate.",
        ],
      },
      supportingLines: [
        "That kind of clarity usually takes real attention to get right.",
        "Most visitors skim — having a clear hierarchy means they still get the message.",
      ],
    },

    // ── BRANDING ──────────────────────────────────────────────

    modern_branding: {
      compliments: {
        professional: [
          "The branding feels much more polished than most businesses in the space.",
          "The overall branding gives a strong first impression.",
          "The brand identity comes across clearly — it's well-considered.",
        ],
        casual: [
          "The branding looks great honestly — much sharper than a lot of competitors.",
          "Really solid branding. It feels cohesive and professional.",
          "The brand looks the part — more than most in this space.",
        ],
        direct: [
          "Strong branding. It looks more considered than most businesses at this level.",
          "The brand identity is clear and it holds up well visually.",
          "Modern, clean branding — it works.",
        ],
        friendly: [
          "The branding is so nicely done — it really stands out in the best way!",
          "Love the brand look — it feels really cohesive and professional!",
          "The branding looks brilliant — polished and modern.",
        ],
      },
      supportingLines: [
        "That kind of visual credibility takes time to build — it's worth protecting.",
        "It makes a difference when the brand looks like it's been thought through.",
      ],
    },

    consistent_colors: {
      compliments: {
        professional: [
          "The colour palette is cohesive — the site doesn't feel visually noisy.",
          "Consistent colour use throughout — it gives the brand a unified feel.",
          "The colour choices work well together and support the overall brand.",
        ],
        casual: [
          "The colour scheme is really consistent — the whole site feels pulled together.",
          "Love that the colours are consistent throughout — it looks intentional.",
          "Nice, consistent palette — gives the site a professional feel.",
        ],
        direct: [
          "Consistent palette — the visual identity holds together well.",
          "The colours work. Clean and consistent across the site.",
          "Good colour discipline — everything looks intentional.",
        ],
        friendly: [
          "The colour palette is so well put together — it all flows really nicely!",
          "The colours are so consistent throughout — it gives such a polished feel!",
          "The palette is lovely — it really ties the whole brand together.",
        ],
      },
      supportingLines: [
        "Colour consistency is something a lot of sites get wrong — not this one.",
      ],
    },

    polished_layout: {
      compliments: {
        professional: [
          "The overall presentation feels surprisingly professional.",
          "The layout is well-spaced and easy to read — clearly been thought through.",
          "There's a polish to the overall design that communicates credibility.",
        ],
        casual: [
          "The overall look is polished — it holds up really well.",
          "Honestly, clean and polished. It puts a lot of competitors to shame.",
          "The whole layout just feels considered.",
        ],
        direct: [
          "Polished layout — the spacing and structure work well together.",
          "The overall design is well-executed.",
          "The layout is clean. It gives a professional impression.",
        ],
        friendly: [
          "The whole layout is just so polished — you can tell real care went into it!",
          "The overall look is really impressive — it's clearly been done properly!",
          "Love how polished everything looks — it gives such a good first impression!",
        ],
      },
      supportingLines: [
        "It's the kind of thing that lifts perceived value without the visitor knowing why.",
      ],
    },

    // ── STRUCTURE ─────────────────────────────────────────────

    organized_navigation: {
      compliments: {
        professional: [
          "The navigation is well-organised — finding what you need is intuitive.",
          "The site structure is logical and easy to move through.",
          "The nav makes it easy to understand what the site offers at a glance.",
        ],
        casual: [
          "The navigation is really clean — you can find what you need straight away.",
          "Easy to navigate — the structure makes sense.",
          "The nav is well thought out. No hunting around.",
        ],
        direct: [
          "Good navigation structure — clear and easy to use.",
          "The site is easy to navigate. The menu does its job well.",
          "Logical nav structure — visitors can find their way around quickly.",
        ],
        friendly: [
          "The navigation is so intuitive — really easy to find everything!",
          "Love how clear and organised the nav is!",
          "The site is really easy to get around — the navigation is great.",
        ],
      },
      supportingLines: [
        "A lot of sites make visitors work to find things — yours doesn't.",
      ],
    },

    clear_cta_structure: {
      compliments: {
        professional: [
          "The calls to action are well-positioned — it's clear what the next step is.",
          "The CTA structure is clear and doesn't leave visitors guessing.",
          "The site already gives a strong first impression and makes the next step obvious.",
        ],
        casual: [
          "The CTAs are clear — you know exactly what to do next on the page.",
          "Nice CTA placement — it guides visitors naturally.",
          "It's really clear what you want visitors to do. That's harder to get right than it sounds.",
        ],
        direct: [
          "Clear CTA structure — the intended next step is obvious.",
          "The calls to action are well-placed and easy to identify.",
          "Good CTA setup — no ambiguity about what action to take.",
        ],
        friendly: [
          "The CTAs are so well placed — it really guides you through the page!",
          "Really clear calls to action — you always know what step to take next!",
          "The CTAs are great — they make the whole journey so easy to follow.",
        ],
      },
      supportingLines: [
        "Clear next steps reduce friction — and that tends to show up in conversions.",
      ],
    },

    clear_offer_presentation: {
      compliments: {
        professional: [
          "The services are presented clearly — there's no ambiguity about what's on offer.",
          "How clearly the services are laid out is genuinely one of the better-done aspects.",
          "The offer presentation is easy to understand — that's rarer than it sounds.",
        ],
        casual: [
          "Really clear on what you offer — it doesn't take effort to figure out.",
          "The services are laid out well. Easy to understand what you do and for who.",
          "Liked how clearly the services are presented — nothing feels vague.",
        ],
        direct: [
          "The offer is clearly defined. No guesswork required.",
          "Services are well-presented — clear scope, clear value.",
          "Clear offer section — visitors know what they're looking at.",
        ],
        friendly: [
          "It's so clear what you offer — I love how well the services are laid out!",
          "The services section is really well done — so easy to understand!",
          "Love how clearly everything is presented — it's really easy to see the value.",
        ],
      },
      supportingLines: [
        "Clarity at this stage often makes the difference between a lead and a bounce.",
      ],
    },

    well_sectioned_content: {
      compliments: {
        professional: [
          "The content is well-divided — it's easy to consume without feeling overwhelmed.",
          "The page is structured in a way that rewards reading without demanding it.",
          "The sectioning is clear — visitors can skim and still understand the offering.",
        ],
        casual: [
          "The page is well broken up — easy to take in without a wall of text.",
          "Good content sections — you can navigate it without effort.",
          "The structure makes the page easy to digest.",
        ],
        direct: [
          "Well-structured content — easy to skim and easy to read fully.",
          "The sections are distinct and well-organised.",
          "Good content flow — structured in a way that makes sense.",
        ],
        friendly: [
          "The content is so nicely structured — everything is easy to find and take in!",
          "I love how well the page is broken up — it's so easy to read!",
          "Great sectioning — the content flows really naturally.",
        ],
      },
      supportingLines: [],
    },

    // ── UX ────────────────────────────────────────────────────

    mobile_friendly: {
      compliments: {
        professional: [
          "The site holds up well on mobile — a lot of visitors will appreciate that.",
          "The mobile layout is solid, which matters more each year.",
          "The site scales well — the mobile experience feels considered.",
        ],
        casual: [
          "The site looks solid on mobile too — a lot of sites fall apart there.",
          "Good mobile layout — it's not just an afterthought.",
          "The mobile version works well. That's worth noting.",
        ],
        direct: [
          "Strong mobile layout — the site works well on smaller screens.",
          "The mobile experience is solid. More visitors than you'd think are on phones.",
          "Good mobile structure — doesn't break or feel cramped.",
        ],
        friendly: [
          "The site looks great on mobile too — love that it's been properly optimised!",
          "Really impressive how well the site holds up on mobile!",
          "The mobile experience is really nice — it works so smoothly.",
        ],
      },
      supportingLines: [
        "More than half of web traffic is mobile — having a solid mobile layout is a real advantage.",
      ],
    },

    booking_system: {
      compliments: {
        professional: [
          "Having a booking system in place reduces friction for new clients — well set up.",
          "The booking integration is a good addition — it removes a step from the conversion process.",
          "The scheduling system makes it easy for prospects to take action immediately.",
        ],
        casual: [
          "Nice that there's a booking system in place — makes it easier for people to reach out.",
          "The booking integration is a smart move — lowers the barrier to getting in touch.",
          "Good having a scheduler there — it makes the next step easy to take.",
        ],
        direct: [
          "Booking system is a smart setup — reduces back-and-forth for new enquiries.",
          "The scheduler removes friction. That's a conversion-friendly setup.",
          "Good having direct scheduling — makes it easy for prospects to commit.",
        ],
        friendly: [
          "Love that there's a booking system — makes it so easy for people to reach out!",
          "The booking integration is such a smart touch — really lowers the barrier!",
          "Having a scheduler in place is brilliant — it makes everything so seamless.",
        ],
      },
      supportingLines: [
        "Reducing the steps to contact is one of the highest-leverage things you can do.",
      ],
    },

    contact_accessibility: {
      compliments: {
        professional: [
          "Contact details are easy to find — that removes a common barrier for new enquiries.",
          "The contact information is prominently placed, which helps with conversions.",
          "Easy to get in touch — the contact details don't require hunting.",
        ],
        casual: [
          "Good that your number is easy to find — a lot of sites bury it.",
          "Contact details are easy to spot — makes a difference.",
          "Nice that reaching out is simple — the contact info is right there.",
        ],
        direct: [
          "Contact info is well-placed — no friction to get in touch.",
          "Good visibility on contact details — it makes the path to enquiry easy.",
          "Clear contact information — visitors know how to reach you without searching.",
        ],
        friendly: [
          "Love that it's so easy to get in touch — your contact details are right there!",
          "The contact accessibility is great — no hunting around needed!",
          "So easy to find how to reach you — that's such a nice touch!",
        ],
      },
      supportingLines: [],
    },

    // ── TRUST ─────────────────────────────────────────────────

    testimonials_present: {
      compliments: {
        professional: [
          "The testimonials section adds credibility — social proof is well-placed.",
          "Having testimonials visible gives prospects the confidence they need before reaching out.",
          "The reviews/testimonials section does real work for the page.",
        ],
        casual: [
          "Good having testimonials on there — it makes a difference for new visitors.",
          "The testimonials are a solid addition — builds trust straight away.",
          "Nice work with the testimonials section — it adds a lot of credibility.",
        ],
        direct: [
          "Testimonials are well-placed — they do the job of building trust before a visit converts.",
          "Good use of social proof. Reviews are visible and credible.",
          "The testimonials section is solid — it addresses doubts before they're raised.",
        ],
        friendly: [
          "The testimonials section is so well done — it really builds trust immediately!",
          "Love seeing those testimonials — they add so much credibility to the page!",
          "The reviews section is brilliant — it gives such a great impression.",
        ],
      },
      supportingLines: [
        "Social proof is often the deciding factor for new visitors on the fence.",
        "A lot of businesses underestimate how much reviews influence first impressions.",
      ],
    },

    reviews_present: {
      compliments: {
        professional: [
          "The review integration adds a layer of trust that's hard to replicate otherwise.",
          "Having reviews visible from the start positions the business well.",
          "The star rating presence builds immediate credibility.",
        ],
        casual: [
          "Great that reviews are visible — it makes a strong impression from the start.",
          "Good having the review badge there — it builds trust fast.",
          "The ratings are a nice touch — gives the site real credibility.",
        ],
        direct: [
          "Reviews are visible and prominent — that works well for trust-building.",
          "The rating display is a smart inclusion — reduces scepticism early.",
          "Good review integration — provides third-party validation upfront.",
        ],
        friendly: [
          "Love the review section — it immediately makes the site feel so trustworthy!",
          "The ratings are such a great addition — they really help build confidence!",
          "The review integration is brilliant — it adds so much credibility!",
        ],
      },
      supportingLines: [
        "Third-party validation on the page means visitors don't have to go looking for it elsewhere.",
      ],
    },

    trust_badges: {
      compliments: {
        professional: [
          "The trust indicators on the page are well-chosen and add real credibility.",
          "The accreditation badges signal professionalism without needing to say it.",
          "The trust elements are well-placed — they communicate legitimacy clearly.",
        ],
        casual: [
          "Good trust signals on the site — things like the badges and logos make a difference.",
          "The trust elements are really well-placed — they do a lot of work silently.",
          "Nice use of trust signals — builds confidence straight away.",
        ],
        direct: [
          "Trust signals are prominent and well-chosen — they support credibility effectively.",
          "Good placement of trust indicators — they communicate professionalism quickly.",
          "The badges and accreditation signals are well-used.",
        ],
        friendly: [
          "The trust signals are so well done — they really help build confidence immediately!",
          "Love the trust badges — they add such an air of credibility and professionalism!",
          "The trust indicators are great — they make the site feel really legitimate and secure.",
        ],
      },
      supportingLines: [
        "Trust elements like these often make the difference on a first visit.",
      ],
    },

    social_links_present: {
      compliments: {
        professional: [
          "The social presence adds a layer of transparency that new visitors appreciate.",
          "Having social links visible shows the business is accessible and active.",
          "The social media presence is well-connected — it adds context to the brand.",
        ],
        casual: [
          "Good that the social links are there — it gives the site more depth.",
          "Nice to see social media well-connected — it adds to the credibility.",
          "The social links are a good touch — they make the brand feel more real.",
        ],
        direct: [
          "Social links are present and accessible — adds to overall brand credibility.",
          "Good social integration — the brand is auditable, which helps with trust.",
          "The social links are visible and connected — that adds a layer of legitimacy.",
        ],
        friendly: [
          "Love that the social links are all there — it really adds to the overall feel!",
          "The social media connections are great — it makes the brand feel so much more approachable!",
          "Nice to see the social links front and centre — it makes the brand feel really accessible.",
        ],
      },
      supportingLines: [],
    },

    case_studies_or_portfolio: {
      compliments: {
        professional: [
          "The case studies section does a lot of the selling without overselling.",
          "The portfolio work is well-presented — it speaks for itself.",
          "Case studies are one of the highest-trust conversion tools, and they're well-used here.",
        ],
        casual: [
          "The case studies / portfolio section is genuinely impressive.",
          "The work speaks for itself on that page — well put together.",
          "Really solid portfolio section — it builds confidence quickly.",
        ],
        direct: [
          "The portfolio/case studies are strong and well-presented.",
          "The work examples make a compelling case — they're well-chosen.",
          "Good portfolio section — demonstrates value without making inflated claims.",
        ],
        friendly: [
          "The case studies are so well done — they really show the quality of the work!",
          "Love the portfolio section — it's such a great showcase!",
          "The case studies are brilliant — they really bring the brand to life!",
        ],
      },
      supportingLines: [
        "Showing real work builds more trust than almost anything else you can put on a page.",
        "That kind of proof section takes the pressure off the rest of the copy.",
      ],
    },

  };

  if (typeof window !== 'undefined') {
    window.Outreach = window.Outreach || {};
    window.Outreach.ComplimentMappings = COMPLIMENT_MAPPINGS;
  }

})();
