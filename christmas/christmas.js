/* Christmas landing page: five ad variants, shared lead collection, one A-page alias. */
window.LW_CHRISTMAS = {
  BOOKING_URL: "https://calendly.com/hello-legacyworks/30min",
  RESERVE_ENDPOINT: "https://formspree.io/f/xrpqqbvq"
};

(function () {
  "use strict";
  var V = {
    "1": { h1: "Save their favorite stories this Christmas!", sub: "Sherry drove her dad to his last show. Now that night lives on in a short film, in her own voice. Save one of your parent's stories this Christmas.", img: "images/stage.jpg", pos: "28% 50%", alt: "Watercolor of an older man delivering a line on stage", quote: "All of a sudden he was twenty years younger, with his big professional voice." },
    "2": { h1: "Do you know how they met?", sub: "Ask them this Christmas. We'll record the answer and bring it to life in watercolor, in their own voices.", img: "images/river.jpg", pos: "50% 40%", alt: "Watercolor of a young couple reading a letter by a desert river", quote: "He said, How would you like to go to Alaska?" },
    "3": { h1: "The gift for parents who have everything.", sub: "Their story, in their own voices, made into a short watercolor film the whole family can keep.", img: "images/porch.jpg", pos: "50% 35%", alt: "Watercolor of an older couple sitting together", quote: "After fifty-five years you can trust we're gonna hang in there to the end." },
    "4": { h1: "Your kids will want your stories too.", sub: "Record one of yours, or one of your parents'. We'll turn it into a short film your family keeps forever.", img: "images/cows.jpg", pos: "30% 50%", alt: "Watercolor of a teenage boy chasing cows across a field", quote: "That was the first time I'd ever heard my dad compliment me." },
    "5": { h1: "One conversation. A film your family keeps forever.", sub: "They talk. We listen, pick the best story and bring it to life in watercolor, in their own voice.", img: "images/couch.jpg", pos: "50% 45%", alt: "Watercolor of an older couple on their living room couch", quote: "That was the last ATV ride we had." }
  };
  var params = new URLSearchParams(window.location.search);
  var pageSlug = window.location.pathname.split("/").filter(Boolean).pop() || "";
  var slugVariants = {
    "voice-at-the-table": "1",
    "the-question": "2",
    "a-gift-that-outlasts": "3",
    "carry-their-story": "4",
    "kept-like-a-painting": "5"
  };
  var ad = (params.get("ad") || slugVariants[pageSlug] || "1").trim().toLowerCase();
  var variant = ad === "1a" ? "1" : (V[ad] ? ad : "1");
  document.querySelectorAll("[data-booking-url]").forEach(function (link) {
    link.href = window.LW_CHRISTMAS.BOOKING_URL;
    link.addEventListener("click", function () { if (window.fbq) fbq("track", "Contact", { content_name: "book-free-call" }); });
  });

  if (ad === "1b") {
    /* Ad B (Sherry real footage) has its own page. Keep the ad and UTM parameters. */
    var base = window.location.pathname.indexOf("/christmas/") !== -1 ? window.location.pathname.replace(/\/christmas\/.*$/, "/christmas/") : "/christmas/";
    window.location.replace(base + "sherry/" + window.location.search);
    return;
  }

  var v = V[variant];
  document.title = v.h1 + " | Legacy Works Christmas";
  var description = document.querySelector('meta[name="description"]');
  if (description) description.content = v.sub;
  document.querySelector('[data-v="h1"]').textContent = v.h1;
  document.querySelector('[data-v="sub"]').textContent = v.sub;
  document.querySelector('[data-v="quote"]').textContent = "\u201c" + v.quote + "\u201d";
  var image = document.querySelector("[data-v-img]");
  image.src = v.img;
  image.alt = v.alt;
  image.style.objectPosition = v.pos;

  var stickyCta = document.createElement("a");
  stickyCta.className = "mobile-sticky-cta";
  stickyCta.href = "#reserve";
  stickyCta.setAttribute("aria-label", "Reserve your story for $50");
  stickyCta.innerHTML = "<span><strong>Reserve your story · $50</strong><small>One conversation and a film to keep</small></span>";
  document.body.appendChild(stickyCta);
  var reserveForm = document.getElementById("reserve-form");
  if (reserveForm && "IntersectionObserver" in window) {
    var reserveObserver = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) { stickyCta.hidden = entry.isIntersecting; });
    }, { threshold: 0.08 });
    reserveObserver.observe(reserveForm);
  } else if (reserveForm) {
    var updateSticky = function () {
      var rect = reserveForm.getBoundingClientRect();
      stickyCta.hidden = rect.top < window.innerHeight && rect.bottom > 0;
    };
    window.addEventListener("scroll", updateSticky, { passive: true });
    window.addEventListener("resize", updateSticky);
    updateSticky();
  }

  function attributionFields() {
    var out = {};
    params.forEach(function (value, key) {
      if (/^utm_/.test(key) || key === "fbclid" || key === "gclid") out[key] = value.slice(0, 200);
    });
    return out;
  }

  var form = document.getElementById("reserve-form");
  if (!form) return;
  var status = form.querySelector("[data-form-status]");
  var submit = form.querySelector('[type="submit"]');
  function say(message, error) {
    status.textContent = message;
    status.style.color = error ? "#A8392F" : "#24433b";
  }
  form.addEventListener("submit", function (event) {
    event.preventDefault();
    say("");
    if (!form.reportValidity()) return;

    var honeypot = form.querySelector('[name="_gotcha"]');
    if (honeypot && honeypot.value.trim()) {
      form.reset();
      say("Thank you. Your request was received.");
      return;
    }

    var data = new FormData(form);
    data.set("ad", ad || "1");
    data.set("creative_variant", variant);
    data.set("concept", v.h1);
    data.set("page", window.location.pathname + window.location.search);
    data.set("_subject", "Christmas story reservation — Ad " + (ad || "1"));
    var attribution = attributionFields();
    Object.keys(attribution).forEach(function (key) { data.set(key, attribution[key]); });

    var originalLabel = submit.textContent;
    submit.disabled = true;
    submit.textContent = "Sending…";
    say("Sending your request…");
    fetch(window.LW_CHRISTMAS.RESERVE_ENDPOINT, {
      method: "POST",
      headers: { "Accept": "application/json" },
      body: data
    }).then(function (response) {
      if (!response.ok) throw new Error("The form service rejected the submission.");
      form.reset();
      if (window.fbq) fbq("track", "Lead", { content_name: "christmas-ad-" + (ad || "1") });
      say("Thank you. Your request was received. We’ll reach out within one business day to arrange your call. This request does not book a time or take payment.");
    }).catch(function () {
      say("Sorry, your request couldn’t be sent. Please try again or call (208) 915-6171.", true);
    }).then(function () {
      submit.disabled = false;
      submit.textContent = originalLabel;
    });
  });
})();
