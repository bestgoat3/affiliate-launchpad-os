/* Empress Divine Chariot — site interactions */
(function () {
  "use strict";
  document.documentElement.classList.remove("no-js");
  var CFG = window.EDC_CONFIG || {};
  var $ = function (s, c) { return (c || document).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); };
  var store = {
    get: function (k, d) { try { var v = localStorage.getItem("edc_" + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem("edc_" + k, JSON.stringify(v)); } catch (e) {} }
  };
  var ICON_CHECK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>';
  var ICON_SPARK = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="m12 2 2.2 6.8L21 11l-6.8 2.2L12 20l-2.2-6.8L3 11l6.8-2.2Z"/></svg>';

  /* ---------- Services ---------- */
  var SERVICES = {
    reading:  { name: "Spiritual Reading", price: 150, label: "$150", unit: "/ hour", mins: 60, type: "book", blurb: "Intuitive insight into your path, love, purpose & next steps" },
    consult:  { name: "1:1 Spiritual Consultation", price: 220, label: "$220", unit: "/ hour", mins: 60, type: "book", blurb: "Strategic + spiritual guidance for clarity and alignment" },
    meet:     { name: "In-Person Meet & Greet", price: 220, label: "$220", unit: "session", mins: 60, type: "book", blurb: "Sit with the Empress face-to-face in Chicago" },
    herbal:   { name: "Herbal & Specialty Custom Work", price: 500, label: "$500–$1,500", unit: "custom", type: "quote", blurb: "Tailored spiritual & herbal creations for your intentions" },
    event:    { name: "Transformational Event Hosting", price: 2000, label: "$2,000", unit: "per event", type: "quote", blurb: "A curated experience that elevates collective energy" },
    music:    { name: "Custom Music for Life's Moments", price: 1500, label: "$1,500", unit: "per piece", type: "quote", blurb: "Original music for funerals, birthdays & celebrations" },
    catering: { name: "Soulful Chef Catering", price: 1000, label: "$1,000", unit: "from", type: "quote", blurb: "Intentional cuisine with soulful presentation" }
  };

  /* ---------- Toast ---------- */
  var toastEl;
  function toast(msg) {
    if (!toastEl) { toastEl = document.createElement("div"); toastEl.className = "toast"; toastEl.setAttribute("role", "status"); document.body.appendChild(toastEl); }
    toastEl.innerHTML = ICON_SPARK + "<span></span>"; toastEl.lastChild.textContent = msg;
    requestAnimationFrame(function () { toastEl.classList.add("show"); });
    clearTimeout(toastEl._t); toastEl._t = setTimeout(function () { toastEl.classList.remove("show"); }, 3600);
  }

  /* ---------- Submit (real endpoint or demo) ---------- */
  function submitLead(kind, data) {
    var payload = Object.assign({ form: kind, page: location.pathname, submitted_at: new Date().toISOString() }, data);
    var log = store.get("submissions", []); log.push(payload); store.set("submissions", log.slice(-50));
    if (window.gtag) window.gtag("event", "generate_lead", { form: kind });
    if (!CFG.FORM_ENDPOINT) return new Promise(function (r) { setTimeout(function () { r({ demo: true }); }, 700); });
    return fetch(CFG.FORM_ENDPOINT, { method: "POST", headers: { "Content-Type": "application/json", "Accept": "application/json" }, body: JSON.stringify(payload) })
      .then(function (res) { if (!res.ok) throw new Error("Network"); return { demo: false }; });
  }

  /* ---------- Validation ---------- */
  function validate(form) {
    var ok = true;
    $$("[required]", form).forEach(function (el) {
      var bad = el.type === "checkbox" ? !el.checked : !String(el.value).trim();
      if (!bad && el.type === "email") bad = !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(el.value);
      if (!bad && el.type === "tel") bad = el.value.replace(/\D/g, "").length < 10;
      el.setAttribute("aria-invalid", bad ? "true" : "false");
      if (bad && ok) { el.focus(); ok = false; }
    });
    return ok;
  }
  function formData(form) { var o = {}; new FormData(form).forEach(function (v, k) { o[k] = v; }); return o; }

  /* ---------- Generic forms ---------- */
  $$("form[data-form]").forEach(function (form) {
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      if (!validate(form)) { toast("Please complete the highlighted fields."); return; }
      var btn = $("button[type=submit]", form), txt = btn.innerHTML;
      btn.disabled = true; btn.textContent = "Sending…";
      submitLead(form.dataset.form, formData(form)).then(function () {
        var ok = form.parentNode.querySelector(".form-success");
        if (ok) { form.style.display = "none"; ok.classList.add("show"); }
        toast(form.dataset.success || "Received — we'll be in touch soon.");
      }).catch(function () {
        toast("Couldn't send. Please call " + CFG.PHONE + ".");
      }).then(function () { btn.disabled = false; btn.innerHTML = txt; });
    });
  });

  /* ---------- Header, progress, rail, sticky CTA ---------- */
  var header = $(".site-header"), bar = $(".progress-bar"), rail = $(".journey-rail"), sticky = $(".sticky-cta");
  function onScroll() {
    var y = window.scrollY, h = document.documentElement.scrollHeight - innerHeight;
    if (header) header.classList.toggle("scrolled", y > 10);
    if (bar) bar.style.transform = "scaleX(" + (h > 0 ? y / h : 0) + ")";
    if (rail) rail.classList.toggle("show", y > innerHeight * 0.6);
    if (sticky) sticky.classList.toggle("show", y > innerHeight * 0.8 && !document.body.classList.contains("modal-open"));
  }
  addEventListener("scroll", onScroll, { passive: true }); onScroll();

  var toggle = $(".menu-toggle");
  if (toggle) {
    toggle.addEventListener("click", function () {
      var open = document.body.classList.toggle("menu-open");
      toggle.setAttribute("aria-expanded", open);
    });
    $$(".nav a").forEach(function (a) { a.addEventListener("click", function () { document.body.classList.remove("menu-open"); toggle.setAttribute("aria-expanded", "false"); }); });
  }

  /* ---------- Reveal + rail active ---------- */
  if ("IntersectionObserver" in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } });
    }, { rootMargin: "0px 0px -8% 0px", threshold: 0.08 });
    $$(".reveal").forEach(function (el) { io.observe(el); });
    if (rail) {
      var links = $$("a", rail);
      var so = new IntersectionObserver(function (entries) {
        entries.forEach(function (e) {
          if (e.isIntersecting) links.forEach(function (a) { a.classList.toggle("active", a.getAttribute("href") === "#" + e.target.id); });
        });
      }, { rootMargin: "-45% 0px -50% 0px" });
      links.forEach(function (a) { var t = $(a.getAttribute("href")); if (t) so.observe(t); });
    }
    var meter = $(".seat-meter .bar i");
    if (meter) new IntersectionObserver(function (en, o) { if (en[0].isIntersecting) { meter.style.width = meter.dataset.w; o.disconnect(); } }).observe(meter);
  } else { $$(".reveal").forEach(function (el) { el.classList.add("in"); }); }

  /* ---------- Mirror checklist ("Is this you?") ---------- */
  var mirror = $("#mirror");
  if (mirror) {
    var items = $$(".mirror-item", mirror), result = $(".mirror-result", mirror), countEl = $("[data-mirror-count]", mirror);
    items.forEach(function (b) {
      b.insertAdjacentHTML("afterbegin", '<span class="check">' + ICON_CHECK + "</span>");
      b.addEventListener("click", function () {
        b.setAttribute("aria-pressed", b.getAttribute("aria-pressed") === "true" ? "false" : "true");
        var n = items.filter(function (x) { return x.getAttribute("aria-pressed") === "true"; }).length;
        result.classList.toggle("show", n > 0);
        countEl.textContent = n === 1 ? "1 of these is speaking to you." : n + " of these are speaking to you.";
      });
    });
  }

  /* ---------- Offer filter tabs ---------- */
  $$(".offer-tab").forEach(function (tab) {
    tab.addEventListener("click", function () {
      $$(".offer-tab").forEach(function (t) { t.setAttribute("aria-selected", t === tab); });
      var f = tab.dataset.filter;
      $$(".offer").forEach(function (o) { o.classList.toggle("hide", f !== "all" && o.dataset.cat !== f); });
    });
  });

  /* ---------- Oracle ---------- */
  var CARDS = [
    { n: "I", sym: "♛", name: "The Crown", key: "Sovereignty", msg: "You were never asking for permission. Lead like it's already yours.", ritual: "Today: say one clear yes and one clear no." },
    { n: "II", sym: "☾", name: "The Moon Gate", key: "Intuition", msg: "The quiet nudge you keep dismissing is the map. Trust what you already know.", ritual: "Today: write down the first answer before you overthink it." },
    { n: "III", sym: "✦", name: "The North Star", key: "Purpose", msg: "Your calling is not lost — it is waiting for you to stop shrinking it.", ritual: "Today: name the one thing you'd do if no one was watching." },
    { n: "IV", sym: "❀", name: "The Garden", key: "Healing", msg: "Rest is not retreat. What you nurture now will bloom in its season.", ritual: "Today: drink something warm, slowly, with intention." },
    { n: "V", sym: "♫", name: "The Song", key: "Expression", msg: "There is a sound only you can make. The world is quieter without it.", ritual: "Today: hum, sing, or play one song that feels like you." },
    { n: "VI", sym: "☉", name: "The Sun Chariot", key: "Momentum", msg: "The reins are in your hands. Move — clarity comes in motion.", ritual: "Today: take one bold step toward the thing you've been circling." },
    { n: "VII", sym: "♡", name: "The Circle", key: "Community", msg: "You are not meant to rise alone. Your people are looking for you too.", ritual: "Today: reach out to someone who feels like home." },
    { n: "VIII", sym: "⚘", name: "The Offering", key: "Abundance", msg: "Give from overflow, not depletion. Receiving is part of the sacred exchange.", ritual: "Today: accept a compliment or gift without deflecting." },
    { n: "IX", sym: "◈", name: "The Mirror", key: "Truth", msg: "What irritates you is pointing at what's ready to be healed.", ritual: "Today: ask 'what is this showing me?' instead of 'why me?'" },
    { n: "X", sym: "✧", name: "The Awakening", key: "Transformation", msg: "The old version of you got you here. Thank her — then let her go.", ritual: "Today: release one habit that no longer fits who you're becoming." },
    { n: "XI", sym: "♢", name: "The Altar", key: "Devotion", msg: "Small daily rituals build an unshakable inner temple.", ritual: "Today: light a candle and set one intention aloud." },
    { n: "XII", sym: "✺", name: "The Empress", key: "Creation", msg: "You are the creative force of your life. Birth the vision boldly.", ritual: "Today: begin the project you keep saying 'someday' to." }
  ];
  var card = $("#oracleCard");
  if (card) {
    var today = new Date().toDateString();
    var drawn = store.get("oracle", null);
    var msgBox = $("#oracleMsg"), drawBtn = $("#oracleDraw"), streakEl = $("#oracleStreak");
    function render(c) {
      $(".oc-numeral", card).textContent = c.n;
      $(".oc-symbol", card).textContent = c.sym;
      $(".oc-front h3", card).textContent = c.name;
      $(".oc-keyword", card).textContent = c.key;
      $(".oc-front p", card).textContent = "“" + c.msg + "”";
      $("h4", msgBox).textContent = c.name + " · " + c.key;
      $("p", msgBox).textContent = c.msg;
      $(".ritual", msgBox).textContent = c.ritual;
    }
    function showStreak() {
      var s = store.get("streak", { n: 0, last: "" });
      if (streakEl && s.n) streakEl.innerHTML = "✦ Daily ritual streak: <b>" + s.n + " day" + (s.n > 1 ? "s" : "") + "</b> — come back tomorrow for your next card.";
    }
    function draw() {
      if (card.classList.contains("flipped")) return;
      var c;
      if (drawn && drawn.day === today) c = CARDS[drawn.i];
      else {
        var i = Math.floor(Math.random() * CARDS.length);
        c = CARDS[i]; drawn = { day: today, i: i }; store.set("oracle", drawn);
        var s = store.get("streak", { n: 0, last: "" });
        var y = new Date(Date.now() - 864e5).toDateString();
        s.n = s.last === y ? s.n + 1 : (s.last === today ? s.n : 1); s.last = today; store.set("streak", s);
      }
      render(c);
      card.classList.add("shuffle");
      setTimeout(function () { card.classList.remove("shuffle"); card.classList.add("flipped"); msgBox.classList.add("show"); showStreak(); }, 800);
      drawBtn.textContent = "Today's card has been drawn";
      drawBtn.disabled = true;
      if (window.gtag) window.gtag("event", "oracle_draw");
    }
    card.addEventListener("click", draw);
    card.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); draw(); } });
    drawBtn.addEventListener("click", draw);
    var share = $("#oracleShare");
    if (share) share.addEventListener("click", function () {
      var c = CARDS[(store.get("oracle", {}) || {}).i || 0];
      var text = "My card today from Empress Divine Chariot: " + c.name + " — “" + c.msg + "”";
      if (navigator.share) navigator.share({ title: "My daily oracle card", text: text, url: location.origin + location.pathname + "#oracle" }).catch(function () {});
      else if (navigator.clipboard) navigator.clipboard.writeText(text + " " + location.href).then(function () { toast("Copied — share your card!"); });
    });
  }

  /* ---------- Modals ---------- */
  var lastFocus;
  function openModal(id) {
    var m = document.getElementById(id); if (!m) return;
    lastFocus = document.activeElement;
    $$(".modal.open").forEach(function (x) { x.classList.remove("open"); });
    m.classList.add("open"); document.body.classList.add("modal-open"); document.body.style.overflow = "hidden";
    if (sticky) sticky.classList.remove("show");
    setTimeout(function () { var f = $(".modal-close", m); if (f) f.focus(); }, 50);
  }
  function closeModal(m) {
    m.classList.remove("open"); document.body.classList.remove("modal-open"); document.body.style.overflow = "";
    if (lastFocus) lastFocus.focus(); onScroll();
  }
  $$(".modal").forEach(function (m) {
    $$("[data-close]", m).forEach(function (b) { b.addEventListener("click", function () { closeModal(m); }); });
  });
  addEventListener("keydown", function (e) { if (e.key === "Escape") { var m = $(".modal.open"); if (m) closeModal(m); } });

  /* ---------- Booking ---------- */
  var bk = $("#booking");
  var B = { svc: null, date: null, slot: null, monthOffset: 0, step: 1 };
  function fmtDate(d) { return d.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" }); }
  function bkStep(n) {
    B.step = n;
    var svc = SERVICES[B.svc];
    var flow = svc && svc.type === "quote" ? ["svc", "quote", "details", "done"] : ["svc", "time", "details", "done"];
    var map = { 1: flow[0], 2: flow[1], 3: flow[2], 4: flow[3] };
    $$(".bk-step", bk).forEach(function (s) { s.classList.toggle("active", s.dataset.step === map[n]); });
    $$(".stepper i", bk).forEach(function (i, idx) { i.classList.toggle("done", idx < n); });
    var labels = { svc: "Choose your offering", time: "Pick a date & time", quote: "Tell us about your vision", details: "Your details", done: "Confirmed" };
    $(".stepper-label", bk).textContent = (n < 4 ? "Step " + n + " of 3 · " : "") + labels[map[n]];
    $(".modal-head h2", bk).textContent = n === 4 ? (svc.type === "quote" ? "Your request is in." : "You're booked.") : (svc ? svc.name : "Begin your session");
    if (map[n] === "details") renderSummary();
    $(".modal-panel", bk).scrollTop = 0;
  }
  function buildSvcList() {
    var list = $(".svc-list", bk);
    list.innerHTML = "";
    Object.keys(SERVICES).forEach(function (k) {
      var s = SERVICES[k];
      var b = document.createElement("button");
      b.type = "button"; b.className = "svc-option"; b.setAttribute("role", "radio"); b.dataset.svc = k;
      b.setAttribute("aria-checked", B.svc === k);
      b.innerHTML = '<span class="radio"></span><span class="t"><b></b><small></small></span><span class="p"></span>';
      b.querySelector("b").textContent = s.name;
      b.querySelector("small").textContent = (s.type === "quote" ? "Custom quote · " : s.mins + " min · ") + s.blurb;
      b.querySelector(".p").textContent = s.label;
      b.addEventListener("click", function () {
        B.svc = k; $$(".svc-option", list).forEach(function (o) { o.setAttribute("aria-checked", o === b); });
        $("[data-next='1']", bk).disabled = false;
      });
      list.appendChild(b);
    });
    $("[data-next='1']", bk).disabled = !B.svc;
  }
  function buildCalendar() {
    var days = $(".days", bk), slots = $(".slots", bk);
    var start = new Date(); start.setHours(0, 0, 0, 0);
    var first = new Date(start); first.setDate(first.getDate() + B.monthOffset * 14);
    var end = new Date(start); end.setDate(end.getDate() + (CFG.BOOKING_WINDOW_DAYS || 28));
    $(".cal-head b", bk).textContent = first.toLocaleDateString("en-US", { month: "long", year: "numeric" });
    $("[data-cal='prev']", bk).disabled = B.monthOffset === 0;
    $("[data-cal='next']", bk).disabled = (B.monthOffset + 1) * 14 >= (CFG.BOOKING_WINDOW_DAYS || 28);
    days.innerHTML = "";
    for (var i = 0; i < 14; i++) {
      var d = new Date(first); d.setDate(first.getDate() + i);
      var btn = document.createElement("button"); btn.type = "button"; btn.className = "day";
      var avail = d > start && d <= end && (CFG.BOOKING_DAYS || [1,2,3,4,5,6]).indexOf(d.getDay()) > -1;
      btn.disabled = !avail;
      btn.innerHTML = d.toLocaleDateString("en-US", { weekday: "short" }) + "<b>" + d.getDate() + "</b>";
      btn.setAttribute("aria-label", fmtDate(d));
      btn.setAttribute("aria-pressed", B.date && B.date.toDateString() === d.toDateString());
      (function (dd, bb) {
        bb.addEventListener("click", function () {
          B.date = dd; B.slot = null; $$(".day", days).forEach(function (x) { x.setAttribute("aria-pressed", x === bb); });
          buildSlots(); $("[data-next='2t']", bk).disabled = true;
        });
      })(d, btn);
      days.appendChild(btn);
    }
    buildSlots();
  }
  function buildSlots() {
    var slots = $(".slots", bk); slots.innerHTML = "";
    if (!B.date) { slots.innerHTML = '<p class="tz-note" style="grid-column:1/-1">Select a highlighted day to see open times.</p>'; return; }
    var seed = B.date.getDate() + B.date.getMonth() * 31;
    (CFG.BOOKING_SLOTS || []).forEach(function (t, i) {
      var b = document.createElement("button"); b.type = "button"; b.className = "slot"; b.textContent = t;
      b.disabled = (seed * 7 + i * 3) % 5 === 0; // simulate already-taken times
      b.setAttribute("aria-pressed", B.slot === t);
      b.addEventListener("click", function () { B.slot = t; $$(".slot", slots).forEach(function (x) { x.setAttribute("aria-pressed", x === b); }); $("[data-next='2t']", bk).disabled = false; });
      slots.appendChild(b);
    });
  }
  function renderSummary() {
    var s = SERVICES[B.svc], fmt = $("input[name=format]:checked", bk);
    var rows = [["Offering", s.name]];
    if (s.type === "book") { rows.push(["When", fmtDate(B.date) + " · " + B.slot + " CT"]); rows.push(["Format", fmt ? fmt.value : "Virtual"]); }
    else { var q = $("#bkQuoteDate", bk).value; if (q) rows.push(["Date", new Date(q + "T12:00").toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })]); }
    rows.push([s.type === "quote" ? "Starting investment" : "Investment", s.label + (s.type === "book" ? "" : " (final quote after consult)")]);
    $(".summary-card", bk).innerHTML = rows.map(function (r, i) {
      return '<div class="row' + (i === rows.length - 1 ? " total" : "") + '"><span>' + r[0] + "</span><b>" + r[1] + "</b></div>";
    }).join("");
  }
  function icsLink() {
    var s = SERVICES[B.svc]; var m = B.slot.match(/(\d+):(\d+) (AM|PM)/);
    var h = (+m[1] % 12) + (m[3] === "PM" ? 12 : 0);
    var st = new Date(B.date); st.setHours(h, +m[2], 0, 0);
    var en = new Date(st.getTime() + s.mins * 60000);
    var f = function (d) { return d.toISOString().replace(/[-:]/g, "").split(".")[0] + "Z"; };
    var ics = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Empress Divine Chariot//EN", "BEGIN:VEVENT", "UID:" + Date.now() + "@empressdivinechariot.com", "DTSTAMP:" + f(new Date()), "DTSTART:" + f(st), "DTEND:" + f(en), "SUMMARY:" + s.name + " with Empress Divine Chariot", "DESCRIPTION:Questions? Call " + CFG.PHONE + " or email " + CFG.EMAIL, "END:VEVENT", "END:VCALENDAR"].join("\r\n");
    return "data:text/calendar;charset=utf8," + encodeURIComponent(ics);
  }
  if (bk) {
    $$("[data-book]").forEach(function (b) {
      b.addEventListener("click", function (e) {
        e.preventDefault();
        var k = b.dataset.book;
        B.svc = SERVICES[k] ? k : null; B.date = null; B.slot = null; B.monthOffset = 0;
        buildSvcList(); buildCalendar();
        $(".bk-details-form", bk).reset(); $("#bkQuoteForm", bk).reset();
        openModal("booking");
        bkStep(B.svc ? 2 : 1);
        if (window.gtag) window.gtag("event", "begin_booking", { service: k });
      });
    });
    $("[data-next='1']", bk).addEventListener("click", function () { bkStep(2); });
    $("[data-next='2t']", bk).addEventListener("click", function () { bkStep(3); });
    $("[data-next='2q']", bk).addEventListener("click", function () {
      var f = $("#bkQuoteForm", bk); if (!validate(f)) return; bkStep(3);
    });
    $$("[data-back]", bk).forEach(function (b) { b.addEventListener("click", function () { bkStep(B.step - 1); }); });
    $("[data-cal='prev']", bk).addEventListener("click", function () { B.monthOffset--; buildCalendar(); });
    $("[data-cal='next']", bk).addEventListener("click", function () { B.monthOffset++; buildCalendar(); });
    $(".bk-details-form", bk).addEventListener("submit", function (e) {
      e.preventDefault(); var f = e.target; if (!validate(f)) return;
      var s = SERVICES[B.svc], btn = $("button[type=submit]", f); btn.disabled = true; btn.textContent = "Confirming…";
      var data = formData(f); data.service = s.name; data.price = s.label;
      if (s.type === "book") { data.date = fmtDate(B.date); data.time = B.slot + " CT"; var fm = $("input[name=format]:checked", bk); data.format = fm ? fm.value : ""; }
      else Object.assign(data, formData($("#bkQuoteForm", bk)));
      submitLead(s.type === "quote" ? "quote_request" : "booking", data).then(function (r) {
        var done = $(".bk-step[data-step='done']", bk);
        var first = (data.name || "").split(" ")[0];
        $("[data-done-title]", done).textContent = first ? "Thank you, " + first + "." : "Thank you.";
        $("[data-done-text]", done).textContent = s.type === "quote"
          ? "Your request for " + s.name + " has been received. Expect a personal reply within 1 business day to shape the details and confirm your quote."
          : "Your " + s.name + " is reserved for " + data.date + " at " + data.time + ". A confirmation is on its way to " + data.email + ".";
        var cal = $("[data-ics]", done); cal.style.display = s.type === "book" ? "" : "none";
        if (s.type === "book") cal.href = icsLink();
        $(".demo-flag", done).style.display = r.demo ? "" : "none";
        var pay = CFG.PAYMENT_LINKS && CFG.PAYMENT_LINKS[B.svc];
        var payBtn = $("[data-pay]", done); payBtn.style.display = pay ? "" : "none"; if (pay) payBtn.href = pay;
        bkStep(4);
        if (window.gtag) window.gtag("event", s.type === "quote" ? "quote_request" : "booking_complete", { service: B.svc, value: s.price, currency: "USD" });
      }).catch(function () { toast("Couldn't confirm online — please call " + CFG.PHONE + "."); })
        .then(function () { btn.disabled = false; btn.textContent = "Confirm"; });
    });
  }

  /* ---------- Quiz ---------- */
  var quiz = $("#quiz");
  if (quiz) {
    var Q = { scores: {}, i: 0 };
    var RESULTS = {
      reading: { title: "A Spiritual Reading", text: "You're standing at a crossroads and craving clarity. A one-hour intuitive reading will illuminate what's really happening beneath the surface — and the next aligned step.", svc: "reading" },
      consult: { title: "A 1:1 Consultation", text: "You already sense the vision — now you need structure. A strategic + spiritual consultation turns your inner knowing into a clear, grounded plan.", svc: "consult" },
      herbal: { title: "Custom Herbal & Specialty Work", text: "Your intention deserves something made just for you. A tailored spiritual and herbal creation will support you between sessions, every single day.", svc: "herbal" },
      awaken: { title: "Awaken the Empress", text: "You're ready for a full-body, in-community activation. Join the Inner Circle list to get first access to the next Sacred Activation Experience.", href: "#awaken" },
      circle: { title: "Join the Circle", text: "You're not just seeking — you're called to serve. Explore an appointed leadership role and help carry this movement forward.", href: "#circle" },
      celebrate: { title: "A Sacred Celebration", text: "You're honoring a meaningful moment. From custom music to soulful catering and full event hosting, let's create something unforgettable.", svc: "event" }
    };
    var qs = $$(".quiz-q", quiz);
    function show(i) { qs.forEach(function (q, n) { q.classList.toggle("active", n === i); }); $$(".stepper i", quiz).forEach(function (s, n) { s.classList.toggle("done", n <= i); }); }
    $$("[data-quiz]").forEach(function (b) { b.addEventListener("click", function (e) { e.preventDefault(); Q = { scores: {}, i: 0 }; show(0); openModal("quiz"); }); });
    $$(".quiz-opt", quiz).forEach(function (o) {
      o.addEventListener("click", function () {
        o.dataset.score.split(" ").forEach(function (k) { Q.scores[k] = (Q.scores[k] || 0) + 1; });
        Q.i++;
        if (Q.i < qs.length - 1) { show(Q.i); return; }
        var best = Object.keys(Q.scores).sort(function (a, b) { return Q.scores[b] - Q.scores[a]; })[0] || "reading";
        var r = RESULTS[best];
        $(".r-name", quiz).textContent = r.title; $(".r-text", quiz).textContent = r.text;
        var go = $(".r-go", quiz);
        go.dataset.target = r.svc || ""; go.dataset.href = r.href || "";
        go.firstChild.textContent = r.svc ? "Book " + r.title.replace(/^An? /, "") + " " : "Show me ";
        store.set("quiz", best);
        show(qs.length - 1);
        if (window.gtag) window.gtag("event", "quiz_complete", { result: best });
      });
    });
    $(".r-go", quiz).addEventListener("click", function () {
      var t = this.dataset.target, h = this.dataset.href;
      closeModal(quiz);
      if (t) { var b = $("[data-book='" + t + "']"); if (b) setTimeout(function () { b.click(); }, 60); }
      else if (h) { var el = $(h); if (el) el.scrollIntoView({ behavior: "smooth" }); }
    });
  }

  /* ---------- Exit-intent (desktop, once per visitor per week) ---------- */
  var exitM = $("#exit");
  if (exitM && matchMedia("(pointer:fine)").matches) {
    var last = store.get("exit_seen", 0);
    if (Date.now() - last > 7 * 864e5) {
      var armed = false; setTimeout(function () { armed = true; }, 12000);
      document.addEventListener("mouseout", function h(e) {
        if (!armed || e.relatedTarget || e.clientY > 10 || $(".modal.open")) return;
        document.removeEventListener("mouseout", h); store.set("exit_seen", Date.now()); openModal("exit");
      });
    }
  }

  /* ---------- Misc ---------- */
  $$("[data-year]").forEach(function (e) { e.textContent = new Date().getFullYear(); });
  if (CFG.GA4_ID) {
    var s = document.createElement("script"); s.async = true; s.src = "https://www.googletagmanager.com/gtag/js?id=" + CFG.GA4_ID; document.head.appendChild(s);
    window.dataLayer = window.dataLayer || []; window.gtag = function () { dataLayer.push(arguments); }; gtag("js", new Date()); gtag("config", CFG.GA4_ID);
  }
})();
