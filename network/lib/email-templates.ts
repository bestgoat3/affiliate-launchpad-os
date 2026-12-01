// Editable in admin (stored in email_templates). {{var}} placeholders; {{brand}} always available.
// Body is plain text with blank-line paragraphs; a line "[button: Label | {{url}}]" renders a button.
export const DEFAULT_TEMPLATES: Record<string, { subject: string; body: string }> = {
  application_received: {
    subject: 'We got your application, {{name}}',
    body: `Thanks for applying to {{brand}}.\n\nThe next step is a short call with the partnerships team. If you have not booked yet, pick a time here:\n\n[button: Book your call | {{booking_url}}]\n\nWe review every application by hand. You will hear from us after your call.`,
  },
  booking_confirmed: {
    subject: 'Your call is booked',
    body: `You are booked with the {{brand}} partnerships team for {{call_time}}.\n\nCome ready to talk about your audience, the content you make, and your goals for the next 90 days.`,
  },
  call_booked: {
    subject: 'Booked: your {{brand}} call, {{call_time}}',
    body: `You're booked with the {{brand}} partnerships team.\n\nWhen: {{call_time}} ({{duration}} minutes)\nWhere: {{meeting_line}}\n\nThe calendar invite is attached, so it lands in your calendar automatically. Come ready to talk about your audience, the content you make, and your goals for the next 90 days.\n\n[button: Add to Google Calendar | {{gcal_url}}]\n\nNeed a different time?\n\n[button: Reschedule or cancel | {{manage_url}}]`,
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
    subject: "You're in. Set up your {{brand}} account",
    body: `Welcome to {{brand}}, {{name}}.\n\nYou have been approved as a partner. Set up your account to get your links. This button works once, only for {{email}}, and expires in 7 days.\n\n[button: Set up your account | {{invite_url}}]`,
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
  owner_alert: { subject: '{{title}}', body: `{{message}}\n\n[button: Open admin | {{app_url}}/admin]` },
  verify_email: { subject: 'Confirm your email', body: `Confirm your email to continue your {{brand}} application.\n\n[button: Confirm email | {{url}}]` },
  password_reset: { subject: 'Reset your password', body: `Use this link to set a new password. It expires in 1 hour.\n\n[button: Reset password | {{url}}]` },
};
