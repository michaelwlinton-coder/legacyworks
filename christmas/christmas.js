/* ============================================================
   LegacyWorks — Christmas ad experiences: config + behavior
   Loaded by all five pages and the router (index.html).

   ┌──────────────────────────────────────────────────────────┐
   │  OPERATOR CONFIG — edit the values in LW_CHRISTMAS below.  │
   │  Everything a non-developer needs to switch on lives here. │
   └──────────────────────────────────────────────────────────┘
   ============================================================ */

window.LW_CHRISTMAS = {
  /* -------- 1. Free 15-minute consultation ------------------------------
     Leave BLANK until a *verified 15-minute* booking URL exists.
     The site's current Calendly event is 30 minutes
     (https://calendly.com/hello-legacyworks/30min) and must NOT be
     labelled as 15 minutes. While this is blank, every
     "Book a free 15-minute call" control stays hidden automatically. */
  BOOKING_15MIN_URL: "",

  /* -------- 2. Ad → page mapping (?ad=N selects an experience) ---------- */
  AD_MAP: {
    "1": "voice-at-the-table.html",   // The Voice at the Table
    "2": "the-question.html",         // The Question You Haven't Asked
    "3": "a-gift-that-outlasts.html", // A Gift That Outlasts Christmas
    "4": "carry-their-story.html",    // Carry Their Story into the New Year
    "5": "kept-like-a-painting.html"  // A Story, Kept Like a Painting
  },

  /* -------- 3. Ad aliases --------------------------------------------------
     The requested "ad A" link ends in ?ad=1a. The source materials do not
     establish which of the five experiences 1a should select, so it is left
     UNRESOLVED (null) rather than guessed. Set it to one of the AD_MAP
     filenames once confirmed, e.g. "1a": "voice-at-the-table.html". */
  AD_ALIASES: {
    "1a": null
  },

  /* -------- 4. Ad → "Watch the film" video --------------------------------
     Paste the SUPPLIED video URL for each ad (an .mp4 URL, a YouTube/Vimeo
     embed URL, etc.). Leave null until the real ad footage is supplied — the
     film button will say the clip isn't available yet rather than play a
     stand-in. Never point one ad at another ad's footage. The Sherry footage
     ad is a separate version and is intentionally not represented here. */
  VIDEO_MAP: {
    "1": null,
    "2": null,
    "3": null,
    "4": null,
    "5": null
  },

  /* -------- 5. Reservation endpoint ---------------------------------------
     Points at the Cloudflare Pages Function in /functions/api/reserve.js,
     which emails hello@legacyworks.us and thomaszc4@gmail.com server-side.
     The browser never holds any email credential. */
  RESERVE_ENDPOINT: "/api/reserve"
};

(function () {
  "use strict";
  var CFG = window.LW_CHRISTMAS;

  /* --- helpers --- */
  function qs(sel, root) { return (root || document).querySelector(sel); }
  function qsa(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function getAd() {
    var p = new URLSearchParams(window.location.search).get("ad");
    return p ? String(p).trim().toLowerCase() : "";
  }
  // Campaign attribution carried from the ad click (preserved by the router redirect).
  function collectAttribution() {
    var p = new URLSearchParams(window.location.search);
    var keys = ["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content", "fbclid", "gclid"];
    var out = {};
    keys.forEach(function (k) { var v = p.get(k); if (v) out[k] = String(v).slice(0, 200); });
    return out;
  }

  /* --- sticky slim nav --- */
  (function stickyBar() {
    var bar = qs(".xbar");
    if (!bar) return;
    var onScroll = function () { bar.classList.toggle("scrolled", window.scrollY > 24); };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
  })();

  /* --- reveal on scroll (mirrors the main site's .reveal behavior) --- */
  (function reveal() {
    var els = qsa(".reveal");
    if (!els.length) return;
    if (!("IntersectionObserver" in window)) { els.forEach(function (el) { el.classList.add("visible"); }); return; }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add("visible"); io.unobserve(e.target); } });
    }, { threshold: 0.12, rootMargin: "0px 0px -40px 0px" });
    els.forEach(function (el) { io.observe(el); });
  })();

  /* --- keep ?ad on internal links so refresh / direct links stay in-variant --- */
  (function persistAd() {
    var ad = getAd();
    if (!ad) return;
    qsa("a[data-keep-ad]").forEach(function (a) {
      var href = a.getAttribute("href") || "";
      if (!href || href.charAt(0) === "#" || /^(https?:|mailto:|tel:)/i.test(href)) return;
      a.setAttribute("href", href + (href.indexOf("?") === -1 ? "?" : "&") + "ad=" + encodeURIComponent(ad));
    });
  })();

  /* --- free 15-minute consult: reveal ONLY when a URL is configured --- */
  (function call15() {
    var url = (CFG.BOOKING_15MIN_URL || "").trim();
    qsa("[data-cta='book-15']").forEach(function (el) {
      if (url) {
        if (el.tagName === "A") { el.setAttribute("href", url); el.setAttribute("target", "_blank"); el.setAttribute("rel", "noopener"); }
        el.hidden = false;
      } else {
        el.hidden = true; // stays hidden until a verified 15-min URL exists
      }
    });
  })();

  /* --- "Watch the film": play supplied footage, or say it isn't available --- */
  (function filmSlots() {
    var ad = getAd();
    qsa(".filmslot").forEach(function (slot) {
      var key = slot.getAttribute("data-ad") || ad;
      var src = CFG.VIDEO_MAP[key] || null;
      var btn = qs(".filmslot-play", slot);
      var note = qs(".filmslot-note", slot);
      if (!src) {
        slot.setAttribute("data-state", "missing");
        if (note) note.textContent = "The film for this ad hasn’t been added yet. (No stand-in clip is shown.)";
        if (btn) { btn.setAttribute("aria-disabled", "true"); btn.setAttribute("tabindex", "-1"); }
        return;
      }
      if (!btn) return;
      btn.addEventListener("click", function () {
        var frame;
        if (/\.(mp4|webm|mov)(\?|$)/i.test(src)) {
          frame = document.createElement("video");
          frame.src = src; frame.controls = true; frame.autoplay = true; frame.playsInline = true;
        } else {
          frame = document.createElement("iframe");
          frame.src = src + (src.indexOf("?") === -1 ? "?" : "&") + "autoplay=1";
          frame.setAttribute("allow", "autoplay; fullscreen; picture-in-picture");
          frame.setAttribute("title", "LegacyWorks Christmas film");
        }
        var inner = qs(".filmslot-inner", slot);
        if (inner) inner.remove();
        slot.appendChild(frame);
      });
    });
  })();

  /* --- reservation form --- */
  (function reserveForms() {
    qsa("form[data-reserve]").forEach(function (form) {
      var statusEl = qs(".rf-status", form) || (function () {
        var s = document.createElement("p"); s.className = "rf-status"; form.appendChild(s); return s;
      })();
      var submitBtn = qs("[type='submit']", form);
      var ad = getAd();
      var concept = form.getAttribute("data-concept") || "";

      function say(msg, kind) { statusEl.textContent = msg; if (kind) statusEl.setAttribute("data-kind", kind); else statusEl.removeAttribute("data-kind"); }

      var fallback = "Please email hello@legacyworks.us or call (208) 915-6171 and we’ll follow up.";

      form.addEventListener("submit", function (e) {
        e.preventDefault();
        say("");

        // validate required fields
        var required = qsa("input[required], textarea[required]", form);
        var bad = required.filter(function (f) { f.removeAttribute("aria-invalid"); return !f.value.trim() || !f.checkValidity(); });
        if (bad.length) {
          bad.forEach(function (f) { f.setAttribute("aria-invalid", "true"); });
          say("Please check the highlighted fields.", "error");
          bad[0].focus();
          return;
        }

        // honeypot: real people leave this blank
        var hp = qs(".rf-hp input", form);
        if (hp && hp.value.trim()) { say("Thank you — your request was received.", "ok"); form.reset(); return; }

        var payload = {
          name: (qs("[name='name']", form) || {}).value || "",
          email: (qs("[name='email']", form) || {}).value || "",
          phone: (qs("[name='phone']", form) || {}).value || "",
          message: (qs("[name='message']", form) || {}).value || "",
          ad: ad,
          concept: concept,
          attribution: collectAttribution(),
          page: window.location.pathname + window.location.search
        };

        var label = submitBtn ? submitBtn.textContent : "";
        if (submitBtn) { submitBtn.disabled = true; submitBtn.textContent = "Sending…"; }
        say("Sending your request…");

        fetch(CFG.RESERVE_ENDPOINT, {
          method: "POST",
          headers: { "Content-Type": "application/json", "Accept": "application/json" },
          body: JSON.stringify(payload)
        }).then(function (res) {
          return res.json().catch(function () { return { ok: false }; }).then(function (data) {
            // Success is shown ONLY when the backend confirms delivery (data.ok === true).
            if (res.ok && data && data.ok === true) {
              form.reset();
              say("Thank you — your request has been received. LegacyWorks will follow up by email to confirm availability and arrange payment. This didn’t book a time or take any payment.", "ok");
            } else if (res.status === 503 || (data && data.error === "email_not_configured")) {
              say("Requests aren’t switched on yet, so nothing was sent. " + fallback, "error");
            } else {
              say("Sorry, your request couldn’t be sent. " + fallback, "error");
            }
          });
        }).catch(function () {
          say("Sorry, your reservation couldn’t be sent. " + fallback, "error");
        }).then(function () {
          if (submitBtn) { submitBtn.disabled = false; submitBtn.textContent = label; }
        });
      });
    });
  })();

  /* --- router (only runs on the page that opts in with data-x-router) --- */
  (function router() {
    var root = qs("[data-x-router]");
    if (!root) return;
    var ad = getAd();
    var target = null, unresolved = false;

    if (ad && Object.prototype.hasOwnProperty.call(CFG.AD_MAP, ad)) {
      target = CFG.AD_MAP[ad];
    } else if (ad && Object.prototype.hasOwnProperty.call(CFG.AD_ALIASES, ad)) {
      if (CFG.AD_ALIASES[ad]) target = CFG.AD_ALIASES[ad];
      else unresolved = true; // alias exists but intentionally not mapped (e.g. 1a)
    }

    if (target) {
      // Preserve ALL query parameters (ad, fbclid, utm_*, gclid, etc.) through the
      // redirect. window.location.search already includes the leading "?" and the ad.
      window.location.replace(target + window.location.search);
      return;
    }

    // No redirect: show the holding screen. Reveal the right message.
    var msg = qs("[data-route-msg]", root);
    if (msg) {
      msg.hidden = false;
      if (unresolved) {
        msg.querySelector("[data-route-unresolved]").hidden = false;
      } else {
        msg.querySelector("[data-route-default]").hidden = false;
      }
    }
  })();
})();
