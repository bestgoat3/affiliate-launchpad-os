// Editable in admin (stored in email_templates). {{var}} placeholders; {{brand}} always available.
// Body is plain text with blank-line paragraphs; a line "[button: Label | {{url}}]" renders a button.
/** The original one-line password_reset copy; installs still holding it exactly are upgraded once at boot. */
export const LEGACY_PASSWORD_RESET_BODY = `Use this link to set a new password. It expires in 1 hour.\n\n[button: Reset password | {{url}}]`;

export const DEFAULT_TEMPLATES: Record<string, { subject: string; body: string }> = {
  application_received: {
    subject: 'We got your application, {{name}}',
    body: `Your application is in.\n\nThanks for applying to {{brand}}, {{name}}. The last step is a 15-minute call with the partnerships team, where we look at your audience together and match you to the right offers. If you haven't booked yet, pick a time that works:\n\n[button: Book your call | {{booking_url}}]\n\nEvery application is reviewed by a person, not a bot. You'll hear from us after your call.`,
  },
  booking_confirmed: {
    subject: 'Your call is booked',
    body: `You are booked with the {{brand}} partnerships team for {{call_time}}.\n\nCome ready to talk about your audience, the content you make, and your goals for the next 90 days.`,
  },
  call_booked: {
    subject: 'Booked: your {{brand}} call, {{call_time}}',
    body: `You're booked.\n\nYour call with the {{brand}} partnerships team is confirmed.\n\nWhen: {{call_time}} ({{duration}} minutes)\nWhere: {{meeting_line}}\n\nThe calendar invite is attached, so it lands in your calendar automatically. Come ready to talk about your audience, the content you make, and your goals for the next 90 days.\n\n[button: Add to Google Calendar | {{gcal_url}}]\n\nNeed a different time?\n\n[button: Reschedule or cancel | {{manage_url}}]`,
  },
  call_rescheduled: {
    subject: 'Updated: your {{brand}} call is now {{call_time}}',
    body: `Your call has moved to {{call_time}} ({{duration}} minutes).\nWhere: {{meeting_line}}\n\nThe updated invite is attached and replaces the old one in your calendar.\n\n[button: Reschedule or cancel | {{manage_url}}]`,
  },
  call_cancelled: {
    subject: 'Cancelled: your {{brand}} call',
    body: `Your call on {{call_time}} is cancelled and removed from your calendar. Whenever you're ready, pick a new time:\n\n[button: Book a new time | {{manage_url}}]`,
  },
  owner_call_booked: {
    subject: '{{action}}: {{name}}, {{call_time}}',
    body: `{{name}} ({{email}}) {{action_lower}} a qualification call.\n\nWhen: {{call_time}}\nScore: {{score}}\nAudience: {{audience}}\nNiche: {{niche}}\nNote: {{note}}\n\nThe calendar invite is attached and goes straight to your calendar.\n\n[button: Open application | {{admin_url}}]`,
  },
  coaching_booked: {
    subject: 'Booked: your {{brand}} growth call, {{call_time}}',
    body: `Your 1:1 growth call is confirmed.\n\nWhen: {{call_time}} ({{duration}} minutes)\nWhere: {{meeting_line}}\n\nWe'll go through your numbers, your best-performing content and a concrete plan to grow your earnings. The calendar invite is attached.\n\n[button: Add to Google Calendar | {{gcal_url}}]\n\nNeed a different time?\n\n[button: Reschedule or cancel | {{manage_url}}]`,
  },
  coaching_rescheduled: {
    subject: 'Moved: your {{brand}} growth call is now {{call_time}}',
    body: `Your growth call has moved to {{call_time}} ({{duration}} minutes). The updated invite is attached and replaces the old one in your calendar.\n\nWhere: {{meeting_line}}\n\n[button: Reschedule or cancel | {{manage_url}}]`,
  },
  coaching_cancelled: {
    subject: 'Cancelled: your {{brand}} growth call',
    body: `Your growth call on {{call_time}} is cancelled and removed from your calendar. Book a new time whenever you're ready:\n\n[button: Book a growth call | {{manage_url}}]`,
  },
  owner_coaching_booked: {
    subject: 'Coaching {{action_lower}}: {{name}}, {{call_time}}',
    body: `{{name}} ({{email}}) {{action_lower}} a growth call.\n\nWhen: {{call_time}}\nLast 30 days: {{stats}}\nGoal: {{goal}}\nPlatforms: {{platforms}}\nBlockers: {{blockers}}\n\nThe calendar invite is attached.\n\n[button: Open partner | {{admin_url}}]`,
  },
  coaching_reminder: { subject: 'Your growth call is {{when}}', body: `Quick reminder: your {{brand}} growth call is at {{call_time}}.\n\nWhere: {{meeting_line}}\n\nHave your last few posts and your stats page open. We'll build your plan from them.\n\n[button: Reschedule or cancel | {{manage_url}}]` },
  call_reminder_24h: { subject: 'Your call is tomorrow', body: `Quick reminder: your {{brand}} call is at {{call_time}}.\n\nWhere: {{meeting_line}}\n\n[button: Reschedule or cancel | {{manage_url}}]` },
  call_reminder_1h: { subject: 'Your call starts in 1 hour', body: `Your {{brand}} call starts at {{call_time}}. See you soon.\n\nWhere: {{meeting_line}}` },
  booking_nudge: {
    subject: 'Finish your application: book your call',
    body: `Your application is in, but you have not booked your call yet. Spots in the founding cohort are limited.\n\n[button: Book your call | {{booking_url}}]`,
  },
  no_show_rebook: {
    subject: 'We missed you. Want to rebook?',
    body: `Looks like the call did not happen. No problem. Pick a new time that works:\n\n[button: Rebook | {{booking_url}}]`,
  },
  approved_invite: {
    subject: "You're in, {{name}}. Start your {{brand}} onboarding",
    body: `You're in, {{name}}.\n\nYou've been approved as a {{brand}} partner. Welcome aboard. Your onboarding takes about 10 minutes and you can stop and come back at any time — your answers save as you go.\n\n[button: Start your onboarding | {{invite_url}}]\n\nWhat happens next:\n\n1. Your profile (3 min): your name, your platforms (Instagram, TikTok, YouTube and more), your audience and your goals.\n2. Your login: create a password or continue with Google.\n3. Partner agreement: a short e-signature.\n4. Payout and tax: done on our payment partner's secure pages. We never see your bank details.\n5. Compliance check: 5 quick questions on disclosure rules.\n6. Pick your offers: your tracked links unlock instantly.\n\nThis link is private to {{email}} and expires on {{expires}}. Questions? Just reply to this email.`,
  },
  creator_invite: {
    subject: '{{name}}, your private invite to {{brand}}',
    body: `You're invited, {{name}}.\n\nWe'd like you in {{brand}}, our private network for finance creators. You get the offers top finance brands pay creators for, your own tracked links and creator page, a real-time dashboard, and a team in your corner. Your payout is shown on every offer before you post.\n\n[button: Start your onboarding | {{invite_url}}]\n\nWhat happens next (about 10 minutes, saves as you go):\n\n1. Your profile: your name, your platforms (Instagram first, then TikTok, YouTube, Facebook, X, Threads, Snapchat), followers and typical views.\n2. Your audience and goals: niche, who watches you, how you create, and your 90-day income goal, so we match the right offers.\n3. Your photo: upload one, or we use your Instagram picture.\n4. Your login: create a password or continue with Google.\n5. Partner agreement and a 5-question compliance check (FTC disclosure basics).\n6. Payout and tax on our payment partner's secure pages. We never store bank details.\n7. Pick your first offers: your personal tracked links unlock right away.\n\nThis invite is private to {{email}} and expires on {{expires}}. Questions? Just reply to this email and the partnerships team will get back to you.`,
  },
  invite_reminder: {
    subject: 'Your {{brand}} invite is waiting',
    body: `Your account is not set up yet. Your invite expires on {{expires}}.\n\n[button: Set up your account | {{invite_url}}]`,
  },
  waitlisted: {
    subject: 'Your {{brand}} application',
    body: `Thank you for applying, {{name}}. Our founding cohort is full right now, so we have put you on the waitlist. We will reach out as soon as a spot opens.`,
  },
  declined: {
    subject: 'Your {{brand}} application',
    body: `Thank you for applying, {{name}}. We are not able to offer a spot right now.{{reason_block}}\n\nWe wish you the best with your content.`,
  },
  info_requested: {
    subject: 'A quick question about your application',
    body: `Thanks for applying, {{name}}. Before we decide, we need a bit more information:\n\n{{message}}\n\nJust reply to this email.`,
  },
  welcome_links: {
    subject: "You're live, {{name}}. Here are your links",
    body: `Your {{brand}} account is active and your {{count}} offer links are ready.\n\nYour creator page (put this in your bio):\n{{creator_page}}\n\n[button: Open your dashboard | {{app_url}}]\n\nYour links:\n\n{{links}}\n\nEvery link tracks clicks instantly. Earnings post the next day, matched to the network's report. Always disclose that you earn a commission. Questions? Just reply to this email.`,
  },
  welcome_day0: {
    subject: 'Quick start: your first link in 5 minutes',
    body: `You are set up. Here is the fastest path to your first conversion:\n\n1. Open the Offers tab and pick one offer that fits your audience.\n2. Copy your link and add it to your bio.\n3. Post one piece of content using a hook from the offer card. Always disclose.\n\n[button: Open your dashboard | {{app_url}}]`,
  },
  welcome_day1: { subject: 'The offers that convert best', body: `Partners see the best results when the offer matches the audience. Business audiences: Business Registration. Savers: High-Yield Savings.\n\n[button: See offers | {{app_url}}/offers]` },
  welcome_day3: { subject: 'Your first conversion push', body: `Most first conversions come from a bio link plus 3 posts in one week. Try a story with a direct link today.\n\n[button: Get your links | {{app_url}}/links]` },
  welcome_day7: { subject: 'Your first week', body: `In your first week you drove {{clicks}} clicks and {{conversions}} conversions. Open your insights to see what is working.\n\n[button: See insights | {{app_url}}]` },
  conversion: { subject: 'New conversion: +{{net}}', body: `You just earned {{net}} on {{offer}}. Status: pending until the advertiser approves it.\n\n[button: See earnings | {{app_url}}]` },
  inactive_nudge: { subject: 'Your links are waiting', body: `No clicks in {{days}} days. One post this week keeps your momentum. Need ideas? Each offer card has ready-made hooks.\n\n[button: Get hooks | {{app_url}}/offers]` },
  paused: { subject: 'Your {{brand}} account is paused', body: `Your account has been paused while we review {{reason}}. Your earned commissions are safe. We will be in touch shortly.` },
  monthly_statement: { subject: 'Your {{month}} statement', body: `Net earned in {{month}}: {{net}}. Pending: {{pending}}. Approved: {{approved}}. Paid: {{paid}}.\n\n[button: Open dashboard | {{app_url}}]` },
  owner_digest: { subject: '{{brand}} daily digest', body: `New applications: {{new_apps}}\nCalls today: {{calls_today}}\nApprovals waiting: {{waiting}}\nTop partner (7d): {{top_partner}}\nSync health: {{sync}}\n\n[button: Open admin | {{app_url}}/admin]` },
  offer_live: {
    subject: '{{offer}} is unlocked for you',
    body: `Good news, {{name}}. You asked for {{offer}}, and it is now live on your account.\n\nYour tracked link is ready on the Offers page, along with hooks and the required disclosure.\n\n[button: Get your link | {{app_url}}/offers]`,
  },
  // Read by the weekly pitch-deck research task from Gmail: keep the subject prefix and the JSON markers stable.
  weekly_network_report: { subject: '{{brand}} weekly network report — week of {{week}}', body: `{{report}}\n\n[button: Open insights | {{insights_url}}]` },
  nightly_backup: {
    subject: '{{brand}} nightly backup — {{date}}',
    body: `Nightly backup for {{date}}\n\nEverything on every creator as of {{taken_at}}: earnings, balances, clicks and contact details. The full data is attached as spreadsheets (creators.csv and totals.csv) plus a complete backup file, and repeated at the bottom of this email.\n\n{{summary}}\n\n[button: Open backups | {{admin_url}}]\n\nRevenue counts posted earnings only, matched to the network's daily report ({{tz}} days).`,
  },
  owner_alert: { subject: '{{title}}',body: `{{message}}\n\n[button: Open admin | {{app_url}}/admin]` },
  verify_email: { subject: 'Confirm your email', body: `Confirm your email to continue your {{brand}} application.\n\n[button: Confirm email | {{url}}]` },
  password_reset: {
    subject: 'Reset your {{brand}} password',
    body: `Reset your password.\n\nWe got a request to reset the password for your {{brand}} account. Tap the button to choose a new one. The link works once and expires in 60 minutes.\n\n[button: Choose a new password | {{url}}]\n\nDidn't ask for this? You can ignore this email. Your password stays the same, and nobody can change it without this link.`,
  },
};
