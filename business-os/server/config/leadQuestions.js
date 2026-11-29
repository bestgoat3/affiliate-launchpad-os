'use strict';

/**
 * The quick questions each booked lead sees on their personal page.
 * Options are worded for the LLC + Credit offer (set 2026-11-29).
 * Edit the wording or options here; keys are what the weekly report groups by,
 * so keep a key the same once leads have answered it.
 */
module.exports = {
  questions: [
    {
      key: 'interest_trigger',
      label: 'What got you interested?',
      options: ['A post or video I saw', 'Someone told me about it', 'I want to fix my credit', 'I need funding for my business', 'I want to start my own business'],
    },
    {
      key: 'main_goal',
      label: 'What do you want most in the next 90 days?',
      options: ['My LLC set up the right way', 'My credit cleaned up', 'Business funding', 'A clear plan to follow'],
    },
    {
      key: 'obstacle',
      label: "What's been in the way so far?",
      options: ["Don't know where to start", 'My credit', 'Money is tight', "Tried before, didn't work", 'No time'],
    },
    {
      key: 'situation',
      label: 'Which is you right now?',
      options: ['Working a job', 'Running a business', 'Between jobs', 'Student', 'Home with family'],
    },
  ],
  freeText: { key: 'call_wish', label: 'Anything you want covered on your call?' },
};
