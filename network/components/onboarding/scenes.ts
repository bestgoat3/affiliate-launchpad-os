// Storyboards shown in a VideoSlot until the real video file is dropped into public/media/{id}.mp4.
// Each scene is a short captioned card; together they run about as long as the planned video.
export interface Scene { kicker: string; title: string; body: string; tone: 'do' | 'dont' | 'info'; ms: number }

export const RULES_SCENES: Scene[] = [
  { kicker: 'Before you start', title: 'What you can and can’t do', body: 'Thirty seconds, then a quick check. These rules protect your audience, your account and your payouts.', tone: 'info', ms: 4000 },
  { kicker: 'Do', title: 'Disclose in every post', body: 'Say it up front, in the content itself: “#ad, I earn a commission if you sign up through my link.” Bio-only doesn’t count.', tone: 'do', ms: 5000 },
  { kicker: 'Don’t', title: 'Promise approval or income', body: 'No “guaranteed approval”, no “free money”, no income claims. Results depend on the person and the provider.', tone: 'dont', ms: 4500 },
  { kicker: 'Don’t', title: 'Pay people to sign up', body: 'Cash, gifts or giveaway entries for signups are incentivized traffic. They get reversed and accounts get paused.', tone: 'dont', ms: 4500 },
  { kicker: 'Don’t', title: 'Bid on brand names', body: 'No search ads on names like the provider’s brand unless they approve it in writing.', tone: 'dont', ms: 4000 },
  { kicker: 'Don’t', title: 'Fake proof', body: 'No edited screenshots, fake reviews or borrowed results. Real, unedited examples only.', tone: 'dont', ms: 4000 },
  { kicker: 'Do', title: 'Use your own links', body: 'Only your assigned links. That’s how every click and conversion is credited to you.', tone: 'do', ms: 4000 },
];

export const TOUR_SCENES: Scene[] = [
  { kicker: 'Welcome', title: 'Your dashboard in two minutes', body: 'Everything you need to earn is in five tabs. Here’s the fastest way through them.', tone: 'info', ms: 6000 },
  { kicker: 'Offers', title: 'Pick what fits your audience', body: 'Each card shows what you earn per approval and an estimate per 1,000 clicks. Start with one or two offers.', tone: 'info', ms: 9000 },
  { kicker: 'Links', title: 'Copy your tracked link', body: 'Every offer has your own link plus sub-links for each place you post: bio, story, YouTube, email. Each is tracked separately.', tone: 'info', ms: 9000 },
  { kicker: 'Creator page', title: 'Share one page with everything', body: 'Your creator page shows your photo, your handles and your offers. Put it in your bio and let people choose.', tone: 'info', ms: 8000 },
  { kicker: 'Posting', title: 'Stories, reels, TikTok, YouTube', body: 'Hook in the first second, show the real steps, disclose up front, link sticker or bio link. Repeat what works.', tone: 'do', ms: 10000 },
  { kicker: 'Stats', title: 'Read your numbers', body: 'Clicks show up live with the app they came from. Double down on the source and the offer that convert.', tone: 'info', ms: 9000 },
  { kicker: 'Payouts', title: 'How you get paid', body: 'Conversions post the next morning, move to approved when the advertiser confirms, then pay out monthly.', tone: 'info', ms: 8000 },
  { kicker: 'Next', title: 'Want help growing faster?', body: 'Book a 1:1 growth call. We’ll look at your numbers together and build your plan.', tone: 'do', ms: 6000 },
];
