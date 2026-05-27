/* ═══════════════════════════════════════════════════════════
   LEAD EXCAVATOR — utils/social-patterns.js
   Shared social URL patterns (GMaps HTML parse + content script)
═══════════════════════════════════════════════════════════ */

'use strict';

(function () {
  const SOCIAL_DEFS = [
    { platform: 'Facebook',      re: /https?:\/\/(?:www\.|m\.|web\.|l\.)?(?:facebook|fb)\.com\/(?!sharer|share\/|dialog\/|plugins\/|photo|video|story\.php|groups\/create|events\/create|pages\/create|ads\/|marketplace\/|watch\/|gaming\/)([a-zA-Z0-9._%+\-]{3,})/i },
    { platform: 'Instagram',     re: /https?:\/\/(?:www\.|m\.)?instagram\.com\/(?!p\/|reel\/|explore\/|stories\/|tv\/|igtv\/|direct\/|accounts\/|legal\/|_u\/)([a-zA-Z0-9_.]{1,30})\/?(?:\?|$|")/i },
    { platform: 'Twitter/X',   re: /https?:\/\/(?:www\.)?(?:twitter|x)\.com\/(?!intent\/|share\/|home|search|hashtag|i\/|compose\/|login|signup|oauth|en\/)([a-zA-Z0-9_]{1,50})/i },
    { platform: 'LinkedIn',      re: /https?:\/\/(?:www\.|[a-z]{2}\.)?linkedin\.com\/(?:company|in|school|pub|showcase|organization)\/([a-zA-Z0-9\-_.]+)/i },
    { platform: 'TikTok',        re: /https?:\/\/(?:www\.|vm\.)?tiktok\.com\/@([a-zA-Z0-9_.]{1,50})/i },
    { platform: 'YouTube',       re: /https?:\/\/(?:www\.|m\.)?youtube\.com\/(?:@|channel\/|user\/|c\/|embed\/)([a-zA-Z0-9\-_]{2,})/i },
    { platform: 'Pinterest',     re: /https?:\/\/(?:www\.|[a-z]{2}\.)?pinterest\.(?:com|[a-z]{2,3})\/([a-zA-Z0-9_\-]{3,})\/?(?:\?|$|")/i },
    { platform: 'Snapchat',      re: /https?:\/\/(?:www\.)?snapchat\.com\/add\/([a-zA-Z0-9_.\-]{3,})/i },
    { platform: 'Tumblr',        re: /https?:\/\/(?:([a-zA-Z0-9\-]{3,})\.tumblr\.com|(?:www\.)?tumblr\.com\/([a-zA-Z0-9_\-]{3,}))/i },
    { platform: 'Reddit',        re: /https?:\/\/(?:www\.|old\.)?reddit\.com\/(?:r|u|user)\/([a-zA-Z0-9_\-]{3,})/i },
    { platform: 'Vimeo',         re: /https?:\/\/(?:www\.)?vimeo\.com\/(?!video\/)([a-zA-Z0-9_\-]+)/i },
    { platform: 'Twitch',        re: /https?:\/\/(?:www\.)?twitch\.tv\/([a-zA-Z0-9_]{3,})/i },
    { platform: 'Dailymotion',   re: /https?:\/\/(?:www\.)?dailymotion\.com\/([a-zA-Z0-9_\-]{3,})/i },
    { platform: 'Rumble',        re: /https?:\/\/(?:www\.)?rumble\.com\/(?:c\/|user\/)([a-zA-Z0-9_\-]+)/i },
    { platform: 'Spotify',       re: /https?:\/\/open\.spotify\.com\/(?:artist|show|user|playlist)\/([a-zA-Z0-9]+)/i },
    { platform: 'SoundCloud',    re: /https?:\/\/(?:www\.)?soundcloud\.com\/([a-zA-Z0-9_\-]{3,})/i },
    { platform: 'Bandcamp',      re: /https?:\/\/(?:([a-zA-Z0-9\-]+)\.bandcamp\.com|(?:www\.)?bandcamp\.com\/([a-zA-Z0-9_\-]+))/i },
    { platform: 'Mixcloud',      re: /https?:\/\/(?:www\.)?mixcloud\.com\/([a-zA-Z0-9_\-]{3,})/i },
    { platform: 'Deezer',        re: /https?:\/\/(?:www\.)?deezer\.com\/(?:[a-z]{2}\/)?(?:artist|show|profile)\/([a-zA-Z0-9_\-]+)/i },
    { platform: 'Apple Music',   re: /https?:\/\/music\.apple\.com\/(?:[a-z]{2}\/)?(?:artist|album|playlist)\/([a-zA-Z0-9_\-]+)/i },
    { platform: 'WhatsApp',      re: /https?:\/\/(?:wa\.me|api\.whatsapp\.com\/send|wa\.link|chat\.whatsapp\.com)\/([a-zA-Z0-9?&=+%\-]+)/i },
    { platform: 'Telegram',      re: /https?:\/\/(?:t\.me|telegram\.me|telegram\.dog)\/([a-zA-Z0-9_]{4,})/i },
    { platform: 'Viber',         re: /https?:\/\/(?:www\.)?(?:chats\.viber\.com|viber\.com\/[a-z]+)\/([a-zA-Z0-9_\-]+)/i },
    { platform: 'Discord',       re: /https?:\/\/(?:www\.)?discord\.(?:gg|com\/invite)\/([a-zA-Z0-9_\-]{2,})/i },
    { platform: 'WeChat',        re: /https?:\/\/(?:www\.)?weixin\.qq\.com\/r\/([a-zA-Z0-9_\-]+)/i },
    { platform: 'Line',          re: /https?:\/\/(?:line\.me|lin\.ee)\/(?:R\/ti\/p\/|ti\/p\/)?([a-zA-Z0-9_@\-]+)/i },
    { platform: 'Signal',        re: /https?:\/\/signal\.me\/#p\/([a-zA-Z0-9+\/=]+)/i },
    { platform: 'Behance',       re: /https?:\/\/(?:www\.)?behance\.net\/([a-zA-Z0-9_\-]{3,})/i },
    { platform: 'Dribbble',      re: /https?:\/\/(?:www\.)?dribbble\.com\/([a-zA-Z0-9_\-]{3,})/i },
    { platform: 'GitHub',        re: /https?:\/\/(?:www\.)?github\.com\/(?!marketplace|sponsors|features|enterprise|pricing|about|login|join|organizations\/)([a-zA-Z0-9_\-]{1,39})/i },
    { platform: 'GitLab',        re: /https?:\/\/(?:www\.)?gitlab\.com\/([a-zA-Z0-9_.\-]{3,})/i },
    { platform: 'Figma',         re: /https?:\/\/(?:www\.)?figma\.com\/@([a-zA-Z0-9_\-]+)/i },
    { platform: 'DeviantArt',    re: /https?:\/\/(?:www\.)?deviantart\.com\/([a-zA-Z0-9_\-]{3,})/i },
    { platform: 'ArtStation',    re: /https?:\/\/(?:www\.)?artstation\.com\/([a-zA-Z0-9_\-]{3,})/i },
    { platform: '500px',         re: /https?:\/\/(?:www\.)?500px\.com\/(?:p\/)?([a-zA-Z0-9_\-]{3,})/i },
    { platform: 'Flickr',        re: /https?:\/\/(?:www\.)?flickr\.com\/(?:photos|people)\/([a-zA-Z0-9@_\-]+)/i },
    { platform: 'Medium',        re: /https?:\/\/(?:(?:www\.)?medium\.com\/@?|([a-zA-Z0-9\-]{3,})\.medium\.com\/)([a-zA-Z0-9_\-]{3,})?/i },
    { platform: 'Substack',      re: /https?:\/\/(?:([a-zA-Z0-9\-]{3,})\.substack\.com|(?:www\.)?substack\.com\/(@[a-zA-Z0-9_]+))/i },
    { platform: 'WordPress',     re: /https?:\/\/(?:([a-zA-Z0-9\-]{3,})\.wordpress\.com|(?:www\.)?wordpress\.com\/([a-zA-Z0-9_\-]+))/i },
    { platform: 'Etsy',          re: /https?:\/\/(?:www\.)?etsy\.com\/shop\/([a-zA-Z0-9_\-]+)/i },
    { platform: 'Amazon',        re: /https?:\/\/(?:www\.)?amazon\.(?:com|co\.uk|de|fr|it|es|ca|com\.au)\/(?:shops|s?eller=|seller-profile)\/([a-zA-Z0-9_\-]+)/i },
    { platform: 'eBay',          re: /https?:\/\/(?:www\.)?ebay\.(?:com|co\.uk|de|fr|it|es)\/usr\/([a-zA-Z0-9_\-]+)/i },
    { platform: 'Shopify',       re: /https?:\/\/([a-zA-Z0-9\-]+)\.myshopify\.com/i },
    { platform: 'Yelp',          re: /https?:\/\/(?:www\.|[a-z]{2}\.)?yelp\.(?:com|[a-z]{2,3})\/biz\/([a-zA-Z0-9_\-]+)/i },
    { platform: 'Trustpilot',    re: /https?:\/\/(?:www\.)?trustpilot\.com\/review\/([a-zA-Z0-9._\-]+)/i },
    { platform: 'Tripadvisor',   re: /https?:\/\/(?:www\.)?tripadvisor\.(?:com|[a-z]{2,3})\/(?:Hotel|Restaurant|Attraction)_Review[^"'\s]*/i },
    { platform: 'Booking',       re: /https?:\/\/(?:www\.)?booking\.com\/hotel\/[a-z]{2}\/([a-zA-Z0-9\-_.]+)/i },
    { platform: 'Airbnb',        re: /https?:\/\/(?:www\.)?airbnb\.(?:com|[a-z]{2,3})\/(?:rooms|users\/show)\/([a-zA-Z0-9_\-]+)/i },
    { platform: 'Glassdoor',     re: /https?:\/\/(?:www\.)?glassdoor\.(?:com|[a-z]{2,3})\/(?:Overview|employer)\/([a-zA-Z0-9_\-]+)/i },
    { platform: 'Clutch',        re: /https?:\/\/(?:www\.)?clutch\.co\/profile\/([a-zA-Z0-9_\-]+)/i },
    { platform: 'G2',            re: /https?:\/\/(?:www\.)?g2\.com\/products\/([a-zA-Z0-9_\-]+)/i },
    { platform: 'Capterra',      re: /https?:\/\/(?:www\.)?capterra\.com\/p\/\d+\/([a-zA-Z0-9_\-]+)/i },
    { platform: 'ProductHunt',   re: /https?:\/\/(?:www\.)?producthunt\.com\/(?:posts|products)\/([a-zA-Z0-9_\-]+)/i },
    { platform: 'Foursquare',    re: /https?:\/\/(?:www\.)?(?:foursquare|swarmapp)\.com\/(?:v\/|venue\/)([a-zA-Z0-9_\-]+)/i },
    { platform: 'Houzz',         re: /https?:\/\/(?:www\.)?houzz\.(?:com|[a-z]{2,3})\/pro\/([a-zA-Z0-9_\-]+)/i },
    { platform: 'Wellfound',     re: /https?:\/\/(?:www\.)?(?:wellfound|angel)\.co\/(?:company|u)\/([a-zA-Z0-9_\-]+)/i },
    { platform: 'VKontakte',     re: /https?:\/\/(?:www\.)?vk\.com\/([a-zA-Z0-9_.\-]{2,})/i },
    { platform: 'Odnoklassniki', re: /https?:\/\/(?:www\.)?ok\.ru\/(?:group\/|profile\/)?([a-zA-Z0-9_\-]+)/i },
    { platform: 'Xing',          re: /https?:\/\/(?:www\.)?xing\.com\/(?:companies|profile)\/([a-zA-Z0-9_\-]+)/i },
    { platform: 'Weibo',         re: /https?:\/\/(?:www\.)?weibo\.com\/(?:u\/)?([a-zA-Z0-9_\-]+)/i },
    { platform: 'Douyin',        re: /https?:\/\/(?:www\.)?douyin\.com\/user\/([a-zA-Z0-9_\-]+)/i },
    { platform: 'Bilibili',      re: /https?:\/\/(?:www\.)?bilibili\.com\/(?:video\/|space\/)([a-zA-Z0-9_\-]+)/i },
    { platform: 'KakaoTalk',     re: /https?:\/\/(?:pf\.)?kakao\.com\/([a-zA-Z0-9_\-]+)/i },
    { platform: 'Naver',         re: /https?:\/\/(?:blog|cafe|post)\.naver\.com\/([a-zA-Z0-9_\-]+)/i },
    { platform: 'Apple Podcast', re: /https?:\/\/podcasts\.apple\.com\/(?:[a-z]{2}\/)?podcast\/[^\/]+\/id(\d+)/i },
    { platform: 'Google Podcast', re: /https?:\/\/podcasts\.google\.com\/feed\/([a-zA-Z0-9_=+\/\-]+)/i },
  ];

  function extractSocialLinksFromHtml(html) {
    const results = [];
    const seen = new Set();
    for (const { platform, re } of SOCIAL_DEFS) {
      const m = html.match(re);
      if (m && !seen.has(platform)) {
        seen.add(platform);
        const url = m[0].replace(/['"<>\s\\].*$/, '').replace(/\/$/, '');
        results.push({ platform, url });
      }
    }
    return results;
  }

  const api = Object.freeze({
    SOCIAL_DEFS,
    extractSocialLinksFromHtml,
  });

  if (typeof globalThis !== 'undefined') {
    globalThis.SocialPatterns = api;
  }
  if (typeof window !== 'undefined') {
    window.SocialPatterns = api;
  }
})();
