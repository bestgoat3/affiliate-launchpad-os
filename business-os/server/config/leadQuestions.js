'use strict';

/**
 * The quick questions each booked lead sees on their personal page.
 * Edit the wording or options here; keys are what the weekly report groups by,
 * so keep a key the same once leads have answered it.
 */
module.exports = {
  questions: [
    {
      key: 'interest_trigger',
      label: 'What got you interested?',
      options: ['A post or video I saw', 'Someone told me about it', 'I need extra income now', 'I want out of my job', 'I want to grow what I already do'],
    },
    {
      key: 'main_goal',
      label: 'What do you want most in the next 90 days?',
      options: ['My first $1K online', '$3K–$5K a month', '$10K+ a month', 'A clear plan to follow'],
    },
    {
      key: 'obstacle',
      label: "What's been in the way so far?",
      options: ["Don't know where to start", 'No time', "Tried before, didn't work", 'Money is tight', 'No audience yet'],
    },
    {
      key: 'situation',
      label: 'Which is you right now?',
      options: ['Working a job', 'Running a business', 'Between jobs', 'Student', 'Home with family'],
    },
  ],
  freeText: { key: 'call_wish', label: 'Anything you want covered on your call?' },
};
