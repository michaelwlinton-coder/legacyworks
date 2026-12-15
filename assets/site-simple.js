// Legacy Works: simple site scripts.
// Video cards show a picture first and only load the player when someone presses play.
(function () {
  document.querySelectorAll('.vid').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var src = '';
      if (btn.dataset.yt) {
        src = 'https://www.youtube-nocookie.com/embed/' + btn.dataset.yt + '?autoplay=1&rel=0';
      } else if (btn.dataset.drive) {
        src = 'https://drive.google.com/file/d/' + btn.dataset.drive + '/preview';
      }
      if (!src) return;
      var frame = document.createElement('iframe');
      frame.src = src;
      frame.title = btn.getAttribute('aria-label') || 'Legacy Works story';
      frame.allow = 'autoplay; encrypted-media; fullscreen; picture-in-picture';
      frame.allowFullscreen = true;
      var holder = document.createElement('div');
      holder.className = btn.className;
      holder.appendChild(frame);
      btn.replaceWith(holder);
    });
  });

  // Meta pixel events for the two kinds of buttons.
  function track(name, data) { if (window.fbq) window.fbq('track', name, data || {}); }
  document.querySelectorAll('.js-consult').forEach(function (a) {
    a.addEventListener('click', function (e) {
      track('Contact');
      if (a.tagName === 'A' && window.Calendly && window.Calendly.initPopupWidget) {
        e.preventDefault();
        window.Calendly.initPopupWidget({ url: a.href });
      }
    });
  });
  document.querySelectorAll('.js-buy').forEach(function (a) {
    a.addEventListener('click', function () { track('InitiateCheckout', { content_name: a.dataset.pkg }); });
  });
})();
