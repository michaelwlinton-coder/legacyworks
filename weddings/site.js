// Wedding page lead form. Posts to the same Formspree form as the Christmas pages.
{
  for (const f of document.querySelectorAll('form[data-lead]')) {
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const note = f.querySelector('.note');
      if (!f.reportValidity()) return;
      const data = Object.fromEntries(new FormData(f).entries());
      data.page = location.href;
      note.textContent = 'Sending...';
      try {
        const r = await fetch(f.dataset.endpoint, {method: 'POST', headers: {'Content-Type': 'application/json', 'Accept': 'application/json'}, body: JSON.stringify(data)});
        if (!r.ok) throw new Error(r.status);
        f.reset();
        note.textContent = 'Thank you! We will reach out soon.';
        if (window.fbq) fbq('track', 'Lead', {content_name: 'weddings'});
      } catch (err) {
        note.textContent = 'That did not go through. Please call (208) 915-6171 or try again.';
      }
    });
  }
  for (const a of document.querySelectorAll('[data-booking-url]')) {
    a.addEventListener('click', () => { if (window.fbq) fbq('track', 'Contact', {content_name: 'weddings-book-free-call'}); });
  }
}
