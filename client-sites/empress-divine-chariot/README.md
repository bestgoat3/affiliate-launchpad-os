# Empress Divine Chariot — Website Redesign

Static, dependency-free site (HTML/CSS/JS). Open `index.html` or deploy the folder as-is.

## Go live (only step left: the domain)
1. Drag this folder into **Netlify Drop** (app.netlify.com/drop) — or import into Vercel / Cloudflare Pages.
2. Add the custom domain `empressdivinechariot.com` in the host's Domain settings and point the DNS records it shows you.

## Receive real bookings & leads (2 minutes)
Open `assets/js/config.js` and paste a form endpoint into `FORM_ENDPOINT`
(Formspree, Web3Forms, GoHighLevel inbound webhook or Zapier webhook — any JSON POST URL).
Until then the site runs in **preview mode**: every flow works and shows confirmation, but nothing is sent.

Optional in the same file: Stripe Payment Links (pay right after booking), GA4 ID, booking days/time slots.

## What's on the page
- Hero + "Is this you?" interactive self-check
- Three pillars (Spirit · Creativity · Leadership)
- Daily oracle card draw (1/day, streak tracker, share)
- Founder story (Beyanka Brewer / Bebe D Chariot)
- Offerings with transparent pricing + filter tabs
- Booking flow: service → date/time (or quote details) → details → confirmation + calendar invite
- 60-second "Find your path" quiz that recommends an offering and opens booking
- Sacred Bali Retreat gallery + waitlist
- Awaken the Empress signature experience
- Join the Circle (5 leadership roles + application form)
- Foundation/trust, Brewja Nation, Be Me shoes, socials, FAQ, contact, newsletter
- Exit-intent offer (desktop), sticky mobile booking bar, SEO + schema markup
- `legal.html`: privacy, terms, SMS consent, spiritual services disclaimer

## Confirm with the client before launch
- Testimonials (Sarah L., James T.) came from the old site — replace with real client quotes if those were template placeholders.
- Founder quote, reschedule policy (24h) and retreat destination options are suggested copy.
