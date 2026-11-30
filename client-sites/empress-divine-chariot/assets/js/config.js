/* =====================================================================
   SITE SETTINGS — the only file that needs editing before launch.
   Everything works in "demo mode" until FORM_ENDPOINT is set.
   ===================================================================== */
window.EDC_CONFIG = {
  // Where every form (bookings, quotes, circle applications, contact, newsletter) is sent.
  // Paste a Formspree / Web3Forms / GoHighLevel / Zapier webhook URL here (accepts JSON POST).
  // Leave empty = demo mode (submissions are saved in the browser and shown as confirmed).
  FORM_ENDPOINT: "",

  // Optional: Stripe Payment Links per service. If set, client is sent to pay right after booking.
  PAYMENT_LINKS: {
    reading: "",
    consult: "",
    meet: ""
  },

  // Optional: Google Analytics 4 measurement ID, e.g. "G-XXXXXXX"
  GA4_ID: "",

  PHONE: "(847) 613-5955",
  PHONE_TEL: "+18476135955",
  EMAIL: "info@empressdivinechariot.com",

  // Booking hours (Central Time). Days: 0 = Sun ... 6 = Sat
  BOOKING_DAYS: [1, 2, 3, 4, 5, 6],
  BOOKING_SLOTS: ["10:00 AM", "11:30 AM", "1:00 PM", "2:30 PM", "4:00 PM", "5:30 PM"],
  BOOKING_WINDOW_DAYS: 28
};
