# LegacyWorks Christmas Ad Landing Page

**Status:** The source design is integrated locally. It remains `noindex`; deployment and live form collection have not been verified.

## Page and creative variants

The design supplied in `Downloads/Legacy Works Christmas landing page (1)` is now the single page at `christmas/index.html`. It uses the supplied watercolor images in `christmas/images/` and includes five creative variants, selected by `?ad=1` through `?ad=5`:

| URL | Creative |
|---|---|
| `/christmas/` | Defaults to variant 1 |
| `/christmas/?ad=1` | Their stories won't wait (Sherry's story) |
| `/christmas/?ad=2` | Do you know how they met? |
| `/christmas/?ad=3` | The gift for parents who have everything |
| `/christmas/?ad=4` | Your kids will want your stories too |
| `/christmas/?ad=5` | One conversation. A film your family keeps forever |
| `/christmas/?ad=1a` | Ad A alias; displays creative 1 and records `ad=1a` |
| `/christmas/?ad=1b` | Holding message; Sherry footage assets/page are still pending |

The same page is also available through the five requested clean URLs. Each slug selects its matching variant by default, and an `?ad=1–5` query can override it:

- `/christmas/voice-at-the-table?ad=1`
- `/christmas/the-question?ad=2`
- `/christmas/a-gift-that-outlasts?ad=3`
- `/christmas/carry-their-story?ad=4`
- `/christmas/kept-like-a-painting?ad=5`

Campaign query values such as `utm_*`, `fbclid`, and `gclid` stay on the page and are included with the form submission. “See how it works” points to the explanation section; no ad video URLs have been supplied or wired yet.

## Forms and booking

The reservation form posts to the same Formspree endpoint used by the homepage quote form: `https://formspree.io/f/xrpqqbvq`. Submissions include name, email, phone, who the story is for, gift selection, notes, ad ID, creative variant, page URL, and available campaign values. It shows an inline thank-you message only after Formspree returns a successful response; errors leave the visitor on the page with a retry message.

The form is configured but has not been verified with a real submission. Check the Formspree submissions and notification recipients before sending paid traffic. The legacy `functions/api/reserve.js` endpoint remains in the repository but the page does not call it.

The free consultation link uses the contact page's Calendly URL: `https://calendly.com/hello-legacyworks`.

Mobile refinements in `christmas/christmas-mobile.css` tighten the hero and form layout, enlarge tap targets, add clear keyboard focus, account for phone safe areas, and show a fixed $50 reservation button while scrolling. It hides while the form is on screen. The Calendly consultation buttons remain in the header and hero.

## Launch checklist

- [ ] Submit test forms for variants 1–5 and confirm the details and campaign attribution appear in Formspree; confirm notifications reach the intended people.
- [ ] Supply the ad video URLs and connect the correct clip to each creative.
- [ ] Provide the separate Sherry footage/page assets for `?ad=1b`.
- [ ] Provide the Meta Pixel ID and consent approach if conversion tracking is wanted. No pixel is installed.
- [ ] Remove `noindex` when the page is approved for public launch.

The supplied version includes the $500 in-person option with travel if needed. Watercolor artwork, quotes, and copy come from the supplied source page.
