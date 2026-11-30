/* Empress Divine Chariot — futuristic interaction layer */
(function () {
  "use strict";
  var $ = function (s, c) { return (c || document).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); };
  var reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  var fine = matchMedia("(pointer: fine)").matches;
  var CFG = window.EDC_CONFIG || {};

  /* ---------- Portal intro (first visit per session) ---------- */
  var portal = $(".portal");
  if (portal) {
    var seen = false; try { seen = sessionStorage.getItem("edc_portal") === "1"; sessionStorage.setItem("edc_portal", "1"); } catch (e) {}
    if (seen || reduce) portal.classList.add("done");
    else addEventListener("load", function () { setTimeout(function () { portal.classList.add("done"); }, 650); });
    setTimeout(function () { portal.classList.add("done"); }, 2500); // failsafe
  }

  /* ---------- Starfield with constellations ---------- */
  $$("canvas.starfield").forEach(function (cv) {
    var ctx = cv.getContext("2d"), W, H, dpr, stars = [], mouse = { x: -999, y: -999 }, visible = true, raf;
    var host = cv.parentElement;
    function size() {
      dpr = Math.min(devicePixelRatio || 1, 2);
      W = host.offsetWidth; H = host.offsetHeight;
      cv.width = W * dpr; cv.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      var n = Math.min(140, Math.round(W * H / 9000));
      stars = [];
      for (var i = 0; i < n; i++) stars.push({ x: Math.random() * W, y: Math.random() * H, r: Math.random() * 1.4 + .3, vx: (Math.random() - .5) * .12, vy: (Math.random() - .5) * .12, t: Math.random() * 6.28, gold: Math.random() < .22 });
    }
    function draw() {
      ctx.clearRect(0, 0, W, H);
      for (var i = 0; i < stars.length; i++) {
        var s = stars[i];
        s.x += s.vx; s.y += s.vy; s.t += .02;
        if (s.x < 0) s.x = W; if (s.x > W) s.x = 0; if (s.y < 0) s.y = H; if (s.y > H) s.y = 0;
        var dx = s.x - mouse.x, dy = s.y - mouse.y, d = Math.sqrt(dx * dx + dy * dy);
        if (d < 140) { s.x += dx / d * .6; s.y += dy / d * .6; }
        var a = .45 + Math.sin(s.t) * .35;
        ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, 6.283);
        ctx.fillStyle = s.gold ? "rgba(255,210,77," + a + ")" : "rgba(255,248,235," + a + ")"; ctx.fill();
        for (var j = i + 1; j < stars.length; j++) {
          var o = stars[j], ex = s.x - o.x, ey = s.y - o.y, e = ex * ex + ey * ey;
          if (e < 9000) {
            var near = Math.min(d, Math.sqrt((o.x - mouse.x) * (o.x - mouse.x) + (o.y - mouse.y) * (o.y - mouse.y)));
            var alpha = (1 - e / 9000) * (near < 220 ? .5 : .12);
            ctx.strokeStyle = "rgba(245,183,0," + alpha + ")"; ctx.lineWidth = .6;
            ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(o.x, o.y); ctx.stroke();
          }
        }
      }
      raf = visible ? requestAnimationFrame(draw) : null;
    }
    size(); addEventListener("resize", size);
    host.addEventListener("pointermove", function (e) { var r = cv.getBoundingClientRect(); mouse.x = e.clientX - r.left; mouse.y = e.clientY - r.top; });
    host.addEventListener("pointerleave", function () { mouse.x = mouse.y = -999; });
    if (reduce) { draw(); cancelAnimationFrame(raf); return; }
    new IntersectionObserver(function (en) { visible = en[0].isIntersecting; if (visible && !raf) draw(); }).observe(host);
    draw();
  });

  /* ---------- Cursor glow + dot ---------- */
  if (fine && !reduce) {
    var glow = document.createElement("div"); glow.className = "cursor-glow"; document.body.appendChild(glow);
    var dot = document.createElement("div"); dot.className = "cursor-dot"; document.body.appendChild(dot);
    var gx = 0, gy = 0, tx = 0, ty = 0;
    addEventListener("pointermove", function (e) { tx = e.clientX; ty = e.clientY; dot.style.transform = "translate(" + tx + "px," + ty + "px)"; glow.classList.add("on"); dot.classList.add("on"); }, { passive: true });
    document.addEventListener("mouseleave", function () { glow.classList.remove("on"); dot.classList.remove("on"); });
    (function loop() { gx += (tx - gx) * .12; gy += (ty - gy) * .12; glow.style.transform = "translate(" + gx + "px," + gy + "px)"; requestAnimationFrame(loop); })();
    document.addEventListener("pointerover", function (e) { dot.classList.toggle("hover", !!e.target.closest("a, button, [role=button], input, select, textarea, label")); });
  }

  /* ---------- Kinetic split headlines ---------- */
  $$("[data-split]").forEach(function (el) {
    var i = 0;
    Array.prototype.slice.call(el.childNodes).forEach(function (t) {
      var frag = document.createDocumentFragment();
      if (t.nodeType === 1) { // keep styled phrases (gold text etc.) intact as one unit
        var w0 = document.createElement("span"); w0.className = "w";
        var in0 = document.createElement("span"); in0.style.transitionDelay = (i++ * 0.07) + "s";
        el.replaceChild(w0, t); in0.appendChild(t); w0.appendChild(in0); return;
      }
      if (t.nodeType !== 3) return;
      t.textContent.split(/(\s+)/).forEach(function (part) {
        if (!part) return;
        if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(part)); return; }
        var w = document.createElement("span"); w.className = "w";
        var inner = document.createElement("span"); inner.textContent = part; inner.style.transitionDelay = (i++ * 0.07) + "s";
        w.appendChild(inner); frag.appendChild(w);
      });
      el.replaceChild(frag, t);
    });
    el.classList.add("kinetic");
    var io = new IntersectionObserver(function (en) { if (en[0].isIntersecting) { el.classList.add("in"); io.disconnect(); } }, { threshold: .2 });
    io.observe(el);
  });

  /* ---------- 3D tilt + holographic sheen ---------- */
  if (fine && !reduce) {
    $$("[data-tilt]").forEach(function (el) {
      var max = parseFloat(el.dataset.tilt) || 8;
      el.classList.add("tilt");
      el.addEventListener("pointermove", function (e) {
        var r = el.getBoundingClientRect(), px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height;
        var base = el.classList.contains("flipped") ? "rotateY(180deg) " : "";
        el.style.transform = "perspective(1000px) " + base + "rotateX(" + ((.5 - py) * max) + "deg) rotateY(" + ((px - .5) * max * (base ? -1 : 1)) + "deg)";
        el.style.setProperty("--mx", px * 100 + "%"); el.style.setProperty("--my", py * 100 + "%");
        el.style.setProperty("--hx", px * 100 + "%"); el.style.setProperty("--hy", py * 100 + "%");
        el.classList.add("tilting");
      });
      el.addEventListener("pointerleave", function () { el.style.transform = ""; el.classList.remove("tilting"); });
    });

    /* Magnetic buttons */
    $$(".btn-gold.btn-lg, .header-cta .btn-gold, [data-magnetic]").forEach(function (b) {
      b.classList.add("magnetic");
      b.addEventListener("pointermove", function (e) {
        var r = b.getBoundingClientRect();
        b.style.transform = "translate(" + (e.clientX - r.left - r.width / 2) * .18 + "px," + (e.clientY - r.top - r.height / 2) * .3 + "px)";
      });
      b.addEventListener("pointerleave", function () { b.style.transform = ""; });
    });

    /* Parallax */
    var px = $$("[data-parallax]");
    if (px.length) {
      var tick = false;
      addEventListener("scroll", function () {
        if (tick) return; tick = true;
        requestAnimationFrame(function () {
          px.forEach(function (el) {
            var r = el.getBoundingClientRect(); if (r.bottom < 0 || r.top > innerHeight) return;
            var k = parseFloat(el.dataset.parallax) || .08;
            el.style.transform = "translate3d(0," + ((r.top + r.height / 2 - innerHeight / 2) * -k) + "px,0)";
          });
          tick = false;
        });
      }, { passive: true });
    }
  }

  /* ---------- Moon phase (astronomical approximation) ---------- */
  var SYN = 29.530588853;
  function moonData(date) {
    var ref = Date.UTC(2000, 0, 6, 18, 14);
    var age = ((date.getTime() - ref) / 864e5) % SYN; if (age < 0) age += SYN;
    var illum = (1 - Math.cos(2 * Math.PI * age / SYN)) / 2;
    var names = [
      ["New Moon", "Plant seeds. Set intentions in the dark soil of possibility."],
      ["Waxing Crescent", "Take the first brave step. Momentum loves a beginning."],
      ["First Quarter", "Decide and act. Obstacles now are invitations to commit."],
      ["Waxing Gibbous", "Refine and trust the process. You're closer than it looks."],
      ["Full Moon", "Celebrate, release and receive. What's hidden is illuminated."],
      ["Waning Gibbous", "Share your wisdom. Gratitude multiplies what you have."],
      ["Last Quarter", "Let go of what no longer fits. Forgive, clear, make space."],
      ["Waning Crescent", "Rest and surrender. Restoration is sacred work."]
    ];
    var idx = Math.floor(((age / SYN) * 8) + .5) % 8;
    var nextFull = (SYN / 2 - age + SYN) % SYN;
    return { age: age, illum: illum, name: names[idx][0], msg: names[idx][1], waxing: age < SYN / 2, nextFull: nextFull };
  }
  function moonSVG(m, size) {
    var r = 46, c = 50, k = Math.cos(2 * Math.PI * m.age / SYN); // 1 new → -1 full
    var rx = Math.abs(k) * r, sweepOuter = m.waxing ? 1 : 0, sweepInner = (k > 0) === m.waxing ? 0 : 1;
    var lit = "M" + c + "," + (c - r) + " A" + r + "," + r + " 0 0," + sweepOuter + " " + c + "," + (c + r) + " A" + rx + "," + r + " 0 0," + sweepInner + " " + c + "," + (c - r) + " Z";
    return '<svg viewBox="0 0 100 100" width="' + size + '" height="' + size + '" aria-hidden="true"><defs><radialGradient id="mg' + size + '" cx="40%" cy="35%"><stop offset="0" stop-color="#FFF6D8"/><stop offset="1" stop-color="#F2C94C"/></radialGradient></defs>' +
      '<circle cx="50" cy="50" r="46" fill="#2C1742" stroke="rgba(255,233,168,.25)"/>' +
      (m.illum > .02 ? '<path d="' + lit + '" fill="url(#mg' + size + ')"/>' : "") + "</svg>";
  }
  var moon = moonData(new Date());
  $$("[data-moon-svg]").forEach(function (el) { el.innerHTML = moonSVG(moon, el.dataset.moonSvg || 96); });
  $$("[data-moon-name]").forEach(function (el) { el.textContent = moon.name; });
  $$("[data-moon-msg]").forEach(function (el) { el.textContent = moon.msg; });
  $$("[data-moon-illum]").forEach(function (el) { el.textContent = Math.round(moon.illum * 100) + "%"; });
  $$("[data-moon-full]").forEach(function (el) {
    var d = Math.round(moon.nextFull);
    el.textContent = d <= 0 ? "Tonight" : d === 1 ? "Tomorrow" : "in " + d + " days";
  });

  /* ---------- Numerology ---------- */
  function reduceNum(n) { while (n > 9 && n !== 11 && n !== 22 && n !== 33) n = String(n).split("").reduce(function (a, b) { return a + +b; }, 0); return n; }
  function digitsSum(str) { return str.replace(/\D/g, "").split("").reduce(function (a, b) { return a + +b; }, 0); }
  var LP = {
    1: ["The Pioneer", "Born to lead and initiate. Your path asks you to trust your own vision and go first."],
    2: ["The Peacemaker", "Intuitive, gentle and powerful in partnership. Your gift is harmony and deep sensing."],
    3: ["The Creator", "Expression is your medicine: words, music, art. Joy is your spiritual practice."],
    4: ["The Builder", "You turn vision into foundation. Discipline and devotion are your sacred tools."],
    5: ["The Free Spirit", "Change, travel and adventure awaken you. Freedom is your teacher."],
    6: ["The Nurturer", "A healer and caretaker at heart. Your lesson is to pour into yourself, too."],
    7: ["The Mystic", "Seeker of hidden truth. Solitude, study and spirit sharpen your inner sight."],
    8: ["The Sovereign", "Abundance, authority and mastery of the material world. Lead with integrity."],
    9: ["The Old Soul", "Compassionate humanitarian. Your purpose is service and graceful release."],
    11: ["The Illuminator", "Master number. Highly intuitive and spiritually sensitive, a channel for light."],
    22: ["The Master Builder", "Master number. You're here to build something that outlives you."],
    33: ["The Master Teacher", "Master number. Love, healing and teaching on a grand scale."]
  };
  var today = new Date();
  var udn = reduceNum(digitsSum(today.getFullYear() + "" + (today.getMonth() + 1) + today.getDate()));
  var UD = { 1: "Begin", 2: "Partner", 3: "Express", 4: "Build", 5: "Shift", 6: "Nurture", 7: "Reflect", 8: "Receive", 9: "Release", 11: "Illuminate", 22: "Manifest", 33: "Heal" };
  $$("[data-ud-num]").forEach(function (el) { el.textContent = udn; });
  $$("[data-ud-word]").forEach(function (el) { el.textContent = "Energy of the day: " + UD[udn]; });
  $$("[data-ud-date]").forEach(function (el) { el.textContent = today.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" }); });
  var meter = $("[data-ud-meter]"); if (meter) setTimeout(function () { meter.style.width = Math.min(100, (udn > 9 ? 9 : udn) / 9 * 100) + "%"; }, 400);

  var lpForm = $("#lpForm");
  if (lpForm) lpForm.addEventListener("submit", function (e) {
    e.preventDefault();
    var v = $("#lpDate").value;
    if (!v) { $("#lpDate").setAttribute("aria-invalid", "true"); $("#lpDate").focus(); return; }
    $("#lpDate").setAttribute("aria-invalid", "false");
    var parts = v.split("-"); // yyyy-mm-dd
    var n = reduceNum(reduceNum(digitsSum(parts[0])) + reduceNum(digitsSum(parts[1])) + reduceNum(digitsSum(parts[2])));
    var d = LP[n] || LP[reduceNum(n)];
    var box = $("#lpResult");
    $("[data-lp-num]", box).textContent = n;
    $("[data-lp-title]", box).textContent = "Life Path " + n + " · " + d[0];
    $("[data-lp-text]", box).textContent = d[1];
    box.classList.add("show");
    try { localStorage.setItem("edc_lifepath", n); } catch (err) {}
    if (window.gtag) window.gtag("event", "life_path_calc", { number: n });
  });

  /* ---------- Next opening ---------- */
  var nextEl = $("[data-next-open]");
  if (nextEl) {
    var days = CFG.BOOKING_DAYS || [1, 2, 3, 4, 5, 6], d0 = new Date();
    for (var i = 1; i < 10; i++) {
      var d = new Date(d0); d.setDate(d0.getDate() + i);
      if (days.indexOf(d.getDay()) > -1) { nextEl.textContent = (i === 1 ? "Tomorrow" : d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })) + " · " + (CFG.BOOKING_SLOTS || ["10:00 AM"])[0]; break; }
    }
  }
})();
