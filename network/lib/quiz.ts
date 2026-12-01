// Compliance check shown during onboarding, right after the 30-second "what you can and can't do" video.
// Scenario-based: each question is a real situation creators hit. `a` is the index of the correct option and
// `why` is the one-line explanation shown after the creator answers. Bump QUIZ_VERSION when the content changes.
export const QUIZ_VERSION = '2026-12b';

export interface QuizQuestion { q: string; options: string[]; a: number; why: string; topic: string }

export const QUIZ: QuizQuestion[] = [
  {
    topic: 'Disclosure on TikTok',
    q: 'You post a TikTok about opening an LLC and put your link in your bio. Where does the disclosure go?',
    options: [
      'Only in my bio, next to the link',
      'In the video itself and the caption, said or shown up front, e.g. "#ad, I earn a commission if you sign up"',
      'Nowhere. Bio links are obviously affiliate links',
    ],
    a: 1,
    why: 'The FTC wants the disclosure where people see it before they act: in the content itself, early, in plain words. A bio alone is easy to miss.',
  },
  {
    topic: 'Instagram stories',
    q: 'You share your link in an Instagram story with a link sticker. What makes it compliant?',
    options: [
      'Instagram’s “Paid partnership” label or clear on-screen text like “I earn a commission from this link” on that story',
      'A disclosure in a story you posted last week',
      'Nothing, stories disappear after 24 hours',
    ],
    a: 0,
    why: 'Every story that carries a link needs its own clear disclosure, on that story, readable without tapping anything.',
  },
  {
    topic: 'YouTube',
    q: 'In a YouTube video you recommend a high-yield savings account and link it in the description. What do you do?',
    options: [
      'Mention it only in the description, below the “Show more” cut',
      'Say it out loud in the video near the recommendation and put it at the top of the description',
      'Add it to your channel’s About page',
    ],
    a: 1,
    why: 'Viewers should hear or see the disclosure in the video, close to the recommendation, and again above the fold in the description.',
  },
  {
    topic: 'Claims',
    q: 'A follower asks, “Will I definitely get approved for this loan?” What’s the right answer?',
    options: [
      '“Yes, everyone gets approved”',
      '“Approval depends on the lender and your situation. Check the terms and see if you qualify.”',
      '“Approval is guaranteed if you use my link”',
    ],
    a: 1,
    why: 'Never promise approval, rates, income or results. Point people to the terms and let the advertiser decide.',
  },
  {
    topic: 'Incentives',
    q: 'You want more signups this week. Which of these is allowed?',
    options: [
      'Pay followers $20 each to sign up through your link',
      'Run a giveaway where entries require signing up through your link',
      'Make better content: a clear hook, a real walkthrough and an honest disclosure',
    ],
    a: 2,
    why: 'Paying or rewarding people to sign up is incentivized traffic. Advertisers reverse it and it gets accounts paused.',
  },
  {
    topic: 'Search ads',
    q: 'Can you run Google or TikTok search ads on a brand name like “ZenBusiness” that point to your link?',
    options: [
      'Yes, as long as I disclose',
      'No. Brand bidding is not allowed unless the advertiser approves it in writing',
      'Only on weekends',
    ],
    a: 1,
    why: 'Bidding on brand names competes with the advertiser’s own ads. It is prohibited by default and causes reversals.',
  },
  {
    topic: 'Proof and links',
    q: 'Which of these is OK?',
    options: [
      'Posting an edited earnings screenshot to look more convincing',
      'Using your own assigned links and real, unedited examples of your own experience',
      'Sharing another creator’s link because it looks better',
    ],
    a: 1,
    why: 'Only use your own assigned links and real, unedited proof. Fake screenshots or reviews break FTC rules and our partner terms.',
  },
];

/** Grades the final answers. Every answer must be correct to pass. */
export function gradeQuiz(picked: number[]): { correct: number; total: number; passed: boolean } {
  const correct = QUIZ.filter((x, i) => picked[i] === x.a).length;
  return { correct, total: QUIZ.length, passed: correct === QUIZ.length };
}
