/* Legacy Works video library test sites: shared sample data and helpers.
   Test only. Prices are draft ideas for Lili to confirm. Nothing here takes payment. */

window.LW = (function () {
  var M = "/library-demos/media/";
  var BOOK = "https://calendly.com/hello-legacyworks/30min";

  var family = {
    name: "The Sample Family",
    storyteller: "Grandma Sherry",
    code: "SHERRY50",
    familyPin: "2468",
    plan: "Full Life Story",
    freeUntil: "December 21, 2027",
    galleryUntil: "March 21, 2027"
  };

  // Horizontal stories. type "file" = our own hosted MP4. type "youtube" = unlisted YouTube video.
  var stories = [
    { id: "hollywood", type: "file", title: "A Hollywood play at nine", teller: "Sherry",
      chapter: "Childhood", year: "1950s", mins: "2:33",
      src: M + "sherry-hollywood-animated.mp4", poster: M + "poster-sherry-school.jpg",
      blurb: "Sherry rode the bus to a Hollywood school, worked in a play every night, and earned $75 a month.",
      clip: M + "clip-hollywood-dream-animated.mp4",
      preview: M + "previews/sherry-animated.mp4" },
    { id: "hollywood-plain", type: "file", title: "The same story, just Sherry", teller: "Sherry",
      chapter: "Childhood", year: "1950s", mins: "2:33",
      src: M + "sherry-hollywood-plain.mp4", poster: M + "poster-sherry-plain.jpg",
      blurb: "The real-footage version, with no paintings. Some families love both.",
      clip: M + "clip-last-time-on-stage-real-footage.mp4",
      preview: M + "previews/sherry-plain.mp4" },
    { id: "night-met", type: "youtube", yt: "kw6gJSOC7Lo", title: "The night I met the man I would marry",
      teller: "A Legacy Works storyteller", chapter: "Love and family", year: "1960s", mins: "Short",
      poster: "https://i.ytimg.com/vi/kw6gJSOC7Lo/hqdefault.jpg",
      blurb: "A first meeting, told by the one who remembers every detail." },
    { id: "grandkid", type: "youtube", yt: "lY9btWi7oAs", title: "Grandma Scott's favorite grandkid",
      teller: "A Legacy Works storyteller", chapter: "Love and family", year: "1980s", mins: "Short",
      poster: "https://i.ytimg.com/vi/lY9btWi7oAs/hqdefault.jpg",
      blurb: "Every family has a favorite grandkid story. This is a sweet one!" },
    { id: "hollywood-short", type: "youtube", yt: "9xBi2ECeZ5g", title: "Cast in a Hollywood play at age nine",
      teller: "Sherry", chapter: "Childhood", year: "1950s", mins: "Short",
      poster: "https://i.ytimg.com/vi/9xBi2ECeZ5g/hqdefault.jpg", preview: M + "previews/sherry-car.mp4",
      blurb: "The short version of Sherry's Hollywood story." }
  ];

  // Vertical clips made for Instagram Reels, Facebook and TikTok.
  var clips = [
    { id: "c1", title: "The turquoise Christmas Schwinn", src: M + "clip-christmas-schwinn-animated.mp4", poster: M + "poster-clip-christmas-schwinn-animated.jpg", preview: M + "previews/clip-christmas-schwinn-animated.mp4" },
    { id: "c2", title: "A Hollywood dream", src: M + "clip-hollywood-dream-animated.mp4", poster: M + "poster-clip-hollywood-dream-animated.jpg", preview: M + "previews/clip-hollywood-dream-animated.mp4" },
    { id: "c3", title: "Last time on stage", src: M + "clip-last-time-on-stage-animated.mp4", poster: M + "poster-clip-last-time-on-stage-animated.jpg", preview: M + "previews/clip-last-time-on-stage-animated.mp4" },
    { id: "c4", title: "Last time on stage, real footage", src: M + "clip-last-time-on-stage-real-footage.mp4", poster: M + "poster-clip-last-time-on-stage-real-footage.jpg", preview: M + "previews/clip-last-time-on-stage-real-footage.mp4" }
  ];

  var prices = {
    session: 100, sessionLaunch: 50, reorderPct: 50, friendPct: 50, monthly: 2.99, galleryDays: 90
  };

  // ---------- small helpers ----------
  function el(html) { var d = document.createElement("div"); d.innerHTML = html.trim(); return d.firstChild; }

  function toast(msg) {
    var t = document.getElementById("lw-toast");
    if (!t) { t = el('<div id="lw-toast" role="status" aria-live="polite"></div>'); document.body.appendChild(t); }
    t.textContent = msg; t.className = "show";
    clearTimeout(t._h); t._h = setTimeout(function () { t.className = ""; }, 3200);
  }

  function copy(text, msg) {
    var done = function () { toast(msg || "Copied!"); };
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).then(done, function () { prompt("Copy this:", text); });
    else { prompt("Copy this:", text); }
  }

  // Share a video file to Instagram, Facebook, Messages etc. using the phone's own share sheet.
  function shareVideo(src, title) {
    var name = (title || "legacy-works-story").replace(/[^a-z0-9]+/gi, "-").toLowerCase() + ".mp4";
    if (navigator.canShare) {
      fetch(src).then(function (r) { return r.blob(); }).then(function (b) {
        var f = new File([b], name, { type: "video/mp4" });
        if (navigator.canShare({ files: [f] })) {
          return navigator.share({ files: [f], title: title, text: title + ", a Legacy Works story" });
        }
        throw new Error("no file share");
      }).catch(function (e) {
        if (e && e.name === "AbortError") return;
        downloadFile(src, name);
        toast("Saved to your device. Open Instagram or Facebook and pick it from your videos.");
      });
    } else {
      downloadFile(src, name);
      toast("Downloading. Then post it from Instagram or Facebook like any video.");
    }
  }

  function downloadFile(src, name) {
    var a = document.createElement("a"); a.href = src; a.download = name || "";
    document.body.appendChild(a); a.click(); a.remove();
  }

  function shareLink(url, title) {
    if (navigator.share) navigator.share({ title: title, url: url }).catch(function () {});
    else copy(url, "Link copied! Paste it in a text or email.");
  }

  function facebookShare(url) {
    window.open("https://www.facebook.com/sharer/sharer.php?u=" + encodeURIComponent(url), "_blank", "noopener,width=600,height=540");
  }

  // ---------- shared pop-ups ----------
  var css = '' +
  '#lw-toast{position:fixed;left:50%;bottom:28px;transform:translate(-50%,30px);opacity:0;background:#1f1a14;color:#fff;padding:14px 20px;border-radius:12px;font:500 16px/1.4 Inter,system-ui,sans-serif;max-width:90vw;z-index:9999;transition:.25s;box-shadow:0 10px 30px rgba(0,0,0,.25);text-align:center}' +
  '#lw-toast.show{opacity:1;transform:translate(-50%,0)}' +
  '.lw-modal{position:fixed;inset:0;background:rgba(20,16,12,.55);display:flex;align-items:center;justify-content:center;z-index:9000;padding:18px}' +
  '.lw-card{background:#fffdf8;color:#1f1a14;border-radius:18px;max-width:480px;width:100%;padding:28px 26px;font:400 17px/1.5 Inter,system-ui,sans-serif;box-shadow:0 20px 60px rgba(0,0,0,.3);max-height:90vh;overflow:auto}' +
  '.lw-card h3{font:500 28px/1.2 "Cormorant Garamond",Georgia,serif;margin:0 0 8px}' +
  '.lw-card p{margin:8px 0;color:#4a4036}' +
  '.lw-code{display:flex;align-items:center;justify-content:space-between;gap:10px;border:2px dashed #b08a4e;border-radius:12px;padding:12px 16px;margin:14px 0;font:600 22px/1 Inter,sans-serif;letter-spacing:.08em}' +
  '.lw-btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;border:0;border-radius:999px;padding:13px 22px;font:600 16px/1 Inter,sans-serif;cursor:pointer;background:#8a6a3b;color:#fff;text-decoration:none}' +
  '.lw-btn.alt{background:#efe6d6;color:#3b2f22}' +
  '.lw-row{display:flex;flex-wrap:wrap;gap:10px;margin-top:14px}' +
  '.lw-x{float:right;background:none;border:0;font-size:28px;line-height:1;cursor:pointer;color:#6b5d4f}' +
  '.lw-field{width:100%;box-sizing:border-box;padding:12px 14px;border:1px solid #d8cbb5;border-radius:10px;font:inherit;margin-top:6px}' +
  '.lw-demo{position:fixed;top:0;left:0;right:0;background:#2f6b4f;color:#fff;font:500 13px/1 Inter,sans-serif;text-align:center;padding:7px 10px;z-index:8000;letter-spacing:.02em}' +
  '.lw-demo a{color:#fff;text-decoration:underline;margin-left:8px}' +
  'body.has-demo{padding-top:28px}' +
  '.lw-demo{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;height:28px;box-sizing:border-box}.lw-short{display:none}' +
  '@media (max-width:640px){.lw-long{display:none}.lw-short{display:inline}.lw-card{padding:24px 20px}.lw-row .lw-btn{flex:1 1 auto}}';
  var st = document.createElement("style"); st.textContent = css; document.head.appendChild(st);

  function modal(html) {
    var m = el('<div class="lw-modal" role="dialog" aria-modal="true"><div class="lw-card"><button class="lw-x" aria-label="Close">&times;</button>' + html + '</div></div>');
    m.addEventListener("click", function (e) { if (e.target === m || e.target.classList.contains("lw-x")) m.remove(); });
    document.addEventListener("keydown", function esc(e) { if (e.key === "Escape") { m.remove(); document.removeEventListener("keydown", esc); } });
    document.body.appendChild(m);
    return m;
  }

  function friendLink() { return location.origin + "/library-demos/?code=" + family.code; }

  function referral() {
    var m = modal('<h3>Give friends 50% off!</h3><p>Every family gets their own code. Anyone you share it with gets ' + prices.friendPct + '% off their first 30-minute story session. Share it with as many friends as you like.</p>' +
      '<div class="lw-code"><span>' + family.code + '</span><button class="lw-btn alt" data-a="copy">Copy</button></div>' +
      '<div class="lw-row"><button class="lw-btn" data-a="share">Text or email it</button><button class="lw-btn alt" data-a="fb">Post on Facebook</button></div>' +
      '<p style="font-size:14px;margin-top:16px">Test site: in the real version the code would work at checkout.</p>');
    m.querySelector('[data-a=copy]').onclick = function () { copy(family.code, "Code copied!"); };
    m.querySelector('[data-a=share]').onclick = function () { shareLink(friendLink(), "Use my code " + family.code + " for 50% off a Legacy Works story session!"); };
    m.querySelector('[data-a=fb]').onclick = function () { facebookShare(friendLink()); };
  }

  function invite() {
    var m = modal('<h3>Invite your family</h3><p>No passwords to remember. Type their phone or email and we send them a link that opens ' + family.storyteller + "'s stories right away.</p>" +
      '<label style="font-weight:600">Phone or email<input class="lw-field" placeholder="(801) 555-0123 or name@email.com" /></label>' +
      '<div class="lw-row"><button class="lw-btn" data-a="send">Send the link</button><button class="lw-btn alt" data-a="copy">Copy family link</button></div>' +
      '<p style="font-size:14px;margin-top:16px">Prefer one code for everyone? The family code is <strong>' + family.familyPin + '</strong>. Anyone with the link and this code can watch.</p>' +
      '<p style="font-size:14px">Test site: nothing is sent from here.</p>');
    m.querySelector('[data-a=send]').onclick = function () { m.remove(); toast("Test site: in the real version they would get a text with their link."); };
    m.querySelector('[data-a=copy]').onclick = function () { copy(location.origin + "/library-demos/theater/", "Family link copied!"); };
  }

  function reorder() {
    var full = prices.session, half = prices.session * (100 - prices.reorderPct) / 100;
    var m = modal('<h3>Record more stories</h3><p>Loved these? Book another 30-minute session and get <strong>' + prices.reorderPct + '% off</strong> as a returning family.</p>' +
      '<p style="font-size:22px;margin:14px 0"><s style="color:#9b8d7d">$' + full + '</s> <strong>$' + half + '</strong> for 30 minutes, usually 2 to 4 stories</p>' +
      '<div class="lw-row"><a class="lw-btn" href="' + BOOK + '" target="_blank" rel="noopener">Pick a time</a><button class="lw-btn alt" data-a="home">We come to you</button></div>' +
      '<p style="font-size:14px;margin-top:16px">Test site: draft prices for Lili to confirm. Real checkout would go here.</p>');
    m.querySelector('[data-a=home]').onclick = function () { m.remove(); toast("In-home visits would be booked here. Pricing is Lili's call."); };
  }

  function upgrade() {
    modal('<h3>Keep them all in one place</h3><p>With the Full Life Story, your videos live in your own family library. Watch on a phone, tablet or TV, invite the whole family, and download anytime.</p>' +
      '<p>Think of it as your own family streaming service for all your home videos. <strong>Free for the first year</strong>, then $' + prices.monthly + ' a month. You can download everything anytime in that year.</p>' +
      '<div class="lw-row"><a class="lw-btn" href="' + BOOK + '" target="_blank" rel="noopener">Talk with Lili</a><a class="lw-btn alt" href="/library-demos/theater/">See a family library</a></div>' +
      '<p style="font-size:14px;margin-top:16px">Test site: draft prices for Lili to confirm.</p>');
  }

  function demoBar() {
    document.body.classList.add("has-demo");
    document.body.insertBefore(el('<div class="lw-demo"><span class="lw-long">Test site with sample videos and draft prices. Nothing here charges a card.</span><span class="lw-short">Test site · sample videos · draft prices</span><a href="/library-demos/">All test sites</a></div>'), document.body.firstChild);
  }

  // ---------- one player for both our own files and YouTube ----------
  var ytReady = null;
  function loadYT() {
    if (ytReady) return ytReady;
    ytReady = new Promise(function (res) {
      if (window.YT && window.YT.Player) return res();
      window.onYouTubeIframeAPIReady = res;
      var s = document.createElement("script"); s.src = "https://www.youtube.com/iframe_api"; document.head.appendChild(s);
    });
    return ytReady;
  }
  // opts: {autoplay, onEnd, controls(bool, default true)}
  function player(box, item, opts) {
    opts = opts || {};
    box.innerHTML = "";
    var api = { play: function () {}, pause: function () {}, destroy: function () { box.innerHTML = ""; } };
    if (item.type === "youtube") {
      var holder = document.createElement("div"); box.appendChild(holder);
      loadYT().then(function () {
        var p = new YT.Player(holder, {
          videoId: item.yt, width: "100%", height: "100%",
          playerVars: { rel: 0, playsinline: 1, origin: location.origin, enablejsapi: 1, autoplay: opts.autoplay ? 1 : 0, controls: opts.controls === false ? 0 : 1, iv_load_policy: 3, cc_load_policy: 0, disablekb: 0 },
          events: { onStateChange: function (e) { if (e.data === 0 && opts.onEnd) opts.onEnd(); if (opts.onState) opts.onState(e.data); } }
        });
        api.play = function () { p.playVideo && p.playVideo(); };
        api.pause = function () { p.pauseVideo && p.pauseVideo(); };
        api.toggle = function () { if (p.getPlayerState && p.getPlayerState() === 1) p.pauseVideo(); else p.playVideo(); };
        api.destroy = function () { try { p.destroy(); } catch (e) {} box.innerHTML = ""; };
      });
    } else {
      var v = document.createElement("video");
      v.src = item.src; v.poster = item.poster || ""; v.playsInline = true; v.controls = opts.controls !== false; v.preload = "metadata";
      if (opts.autoplay) v.autoplay = true;
      v.onended = function () { if (opts.onEnd) opts.onEnd(); };
      if (opts.onState) { v.onplay = function () { opts.onState(1); }; v.onpause = function () { opts.onState(2); }; }
      box.appendChild(v);
      api.play = function () { v.play(); }; api.pause = function () { v.pause(); };
      api.toggle = function () { if (v.paused) v.play(); else v.pause(); };
      api.destroy = function () { v.pause(); box.innerHTML = ""; };
      api.el = v;
    }
    return api;
  }


  // Streaming-style preview: a short muted clip plays over the thumbnail on hover or keyboard focus.
  // On touch screens, the card most in view plays its clip, one at a time.
  var pvCss = false, pvObs = null, pvSeen = [];
  function pvStyle() {
    if (pvCss) return; pvCss = true;
    var st = document.createElement("style");
    st.textContent = ".lw-pv{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;opacity:0;transition:opacity .35s;pointer-events:none;z-index:0;background:transparent!important}" +
      ".lw-pv.on{opacity:1}.lw-pv-host>:not(.lw-pv){z-index:1}";
    document.head.appendChild(st);
  }
  function preview(thumb, item, trigger) {
    if (!thumb || !item || !item.preview) return;
    if (!window.LW_MOTION && window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    pvStyle(); trigger = trigger || thumb;
    if (getComputedStyle(thumb).position === "static") thumb.style.position = "relative";
    thumb.classList.add("lw-pv-host");
    var v = null;
    var want = false, busy = false;
    function start() {
      want = true;
      if ((v && v.isConnected) || busy) return;
      if (thumb.querySelector("video:not(.lw-pv),iframe")) return;
      var go = function (u) {
        busy = false;
        if (!want || (v && v.isConnected)) return;
        v = document.createElement("video");
        v.className = "lw-pv"; v.muted = true; v.loop = true; v.playsInline = true; v.preload = "auto";
        v.setAttribute("muted", ""); v.setAttribute("playsinline", ""); v.setAttribute("aria-hidden", "true");
        v.src = u; thumb.insertBefore(v, thumb.firstChild);
        var p = v.play(); var show = function () { if (v) v.classList.add("on"); };
        if (p && p.then) p.then(show).catch(function () {}); else show();
      };
      if (typeof item.preview === "function") { busy = true; item.preview().then(go, function () { busy = false; }); }
      else go(item.preview);
    }
    function stop() { want = false; if (v) { v.pause(); v.remove(); v = null; } }
    trigger._lwPvStop = stop;
    var hover = window.matchMedia && (matchMedia("(hover: hover)").matches || matchMedia("(any-hover: hover)").matches || matchMedia("(any-pointer: fine)").matches);
    if (hover) {
      var hv = null;
      trigger.addEventListener("mouseenter", function () { clearTimeout(hv); hv = setTimeout(start, 350); });
      trigger.addEventListener("mouseleave", function () { clearTimeout(hv); stop(); });
      trigger.addEventListener("focusin", start); trigger.addEventListener("focusout", stop);
      trigger.addEventListener("click", stop);
    } else if ("IntersectionObserver" in window) {
      thumb._lwPv = { start: start, stop: stop, r: 0 };
      if (!pvObs) pvObs = new IntersectionObserver(function (es) {
        es.forEach(function (e) { e.target._lwPv.r = e.isIntersecting ? e.intersectionRatio : 0; });
        var best = null;
        pvSeen.forEach(function (t) { if (t._lwPv.r >= 0.8 && (!best || t._lwPv.r > best._lwPv.r)) best = t; });
        pvSeen.forEach(function (t) { if (t !== best) t._lwPv.stop(); });
        if (best) best._lwPv.start();
      }, { threshold: [0, 0.5, 0.8, 0.95, 1] });
      pvSeen.push(thumb); pvObs.observe(thumb);
      trigger.addEventListener("click", stop);
    }
  }

  return { preview: preview, player: player, family: family, stories: stories, clips: clips, prices: prices, BOOK: BOOK,
    toast: toast, copy: copy, shareVideo: shareVideo, shareLink: shareLink, facebookShare: facebookShare,
    downloadFile: downloadFile, modal: modal, referral: referral, invite: invite, reorder: reorder, upgrade: upgrade, demoBar: demoBar };
})();
