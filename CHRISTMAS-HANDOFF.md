# LegacyWorks — Christmas Ad Landing Pages (DRAFT)

**Status:** Christmas pages remain `noindex`; deployment and form collection have not been verified.
**Built:** 2026-12-11.

Five art-directed Christmas ad experiences for the $50 session offer, plus a
query-param router, Christmas reservation forms that share the homepage Formspree collection, and this handoff.
All work is **new files** — no existing page or shared stylesheet was modified.

---

## 1. Files added

| File | Purpose |
|---|---|
| `christmas/index.html` | Ad **router**. The single ad destination; reads `?ad=` and sends visitors to the matching experience. Also the holding screen for unmapped ads. |
| `christmas/voice-at-the-table.html` | Concept 1 experience (`?ad=1`). |
| `christmas/the-question.html` | Concept 2 experience (`?ad=2`). |
| `christmas/a-gift-that-outlasts.html` | Concept 3 experience (`?ad=3`). |
| `christmas/carry-their-story.html` | Concept 4 experience (`?ad=4`). |
| `christmas/kept-like-a-painting.html` | Concept 5 experience (`?ad=5`). |
| `christmas/christmas.css` | Page-scoped styles (loaded only by these pages). |
| `christmas/christmas.js` | **All operator config** + behavior (routing, video, reservation form, and consultation CTA). |
| `functions/api/reserve.js` | Legacy Cloudflare Pages Function; not used by the Christmas forms. |
| `CHRISTMAS-HANDOFF.md` | This document. |

**Not touched:** `assets/styles.css`, `assets/main.js`, and every existing `.html`.
The pages reuse the brand stylesheet read-only (`../assets/styles.css`) for tokens,
buttons and the footer, so other pages are unaffected.

---

## 2. The five concepts (each a distinct layout & arc, one brand)

1. **The Voice at the Table** — dark, intimate, audio-forward. Full-screen hero with a
   waveform motif; vertical, cinematic pacing centered on the familiar voice/laugh.
2. **The Question You Haven't Asked** — light and typographic. Opens on a single question,
   then a ruled three-beat arc (question → conversation → film) with a real sample still.
3. **A Gift That Outlasts Christmas** — warm, asymmetric split hero with a keepsake-certificate
   panel; a gifting flow and the "opened again and again" angle (not the generic gift page).
4. **Carry Their Story into the New Year** — quiet, centered, generous whitespace; a
   year-threshold motif. Deliberately gentle — **no guilt, no fear, no deadline urgency.**
5. **A Story, Kept Like a Painting** — gallery layout; the film framed like a painting with a
   museum label. Centers and explains the **watercolor animation** keepsake.

---

## 3. Offer copy (as written on every page)

- **$50**, shown against a struck-through **$200**, for **one 30-minute filmed session**.
- **Watercolor animation included — Christmas only.** Each page states plainly that regular
  sessions start at $200 where animation is an *optional add-on*, and that at Christmas it's included.
- The reservation form states plainly that **submitting it sends a request** — it **does not book
  or hold a calendar time** and **takes no payment**. The on-page copy and the success state both
  say the request was received and that LegacyWorks will follow up to confirm availability and
  arrange payment.
- **No larger-tier price or scope is stated** (Story Keeper / Story Legacy are only linked in the footer).
- **The $500 in-person option is NOT present** on any page — held for your approval (see §7).

---

## 4. URL → page → video mapping

Campaign links point at the router: `https://legacyworks.studio/christmas/?ad=N`
(the public site domain; Cloudflare Pages serves `/christmas/` from `christmas/index.html`).
Note: `legacyworks.us` is used only for email addresses and the verified email sender domain.

| Ad link | Experience page | "Watch the film" video |
|---|---|---|
| `?ad=1` | `voice-at-the-table.html` | `VIDEO_MAP["1"]` — **not supplied (null)** |
| `?ad=2` | `the-question.html` | `VIDEO_MAP["2"]` — **not supplied (null)** |
| `?ad=3` | `a-gift-that-outlasts.html` | `VIDEO_MAP["3"]` — **not supplied (null)** |
| `?ad=4` | `carry-their-story.html` | `VIDEO_MAP["4"]` — **not supplied (null)** |
| `?ad=5` | `kept-like-a-painting.html` | `VIDEO_MAP["5"]` — **not supplied (null)** |
| `?ad=1a` | **UNRESOLVED — not mapped** | — |

- **All** query parameters are preserved through the redirect — `ad`, `fbclid`, `utm_*`, `gclid` —
  so refreshes and direct links stay in-variant. Campaign attribution is captured as fields in the shared Formspree submission.
- All mappings live in one place: the `LW_CHRISTMAS` object at the top of `christmas/christmas.js`.

---

## 5. Unresolved input: `?ad=1a`

The requested "ad A" link ends in `?ad=1a`, but the source materials don't establish which of
the five experiences `1a` should select. **I did not guess.** It is registered as an alias set to
`null` (`AD_ALIASES["1a"]` in `christmas.js`). While null, `/christmas/?ad=1a` shows an honest
"this ad isn't mapped yet" notice instead of silently loading a wrong page.

➡️ **Confirm the intended mapping for `1a`** (e.g. an alias of `ad=1`, or its own page), then set
`AD_ALIASES["1a"] = "voice-at-the-table.html"` (or the correct file).

---

## 6. Missing assets (deliberate slots left in place)

Per the brief, I used only existing LegacyWorks assets and left labelled slots for anything not supplied:

- **Ad videos (all five).** Every "Watch the film" is a real slot driven by `VIDEO_MAP`. Until a
  URL is set, the button is disabled and the slot reads *"The film for this ad hasn't been added
  yet. (No stand-in clip is shown.)"* — **no substitute footage is ever shown.** Supply one video
  URL per ad (hosted `.mp4`, or a YouTube/Vimeo embed URL) and paste into `VIDEO_MAP`.
- **The "Sherry footage" ad** is a separate version and was **not built** — awaiting its files.
- **No customer quotes / family stories / results were invented.** Copy is brand/offer voice only.
  The one photograph used (Concept 2) is an existing LegacyWorks sample still, captioned as such.
- Optional: a dedicated Christmas hero image/film and a real watercolor-animation sample would
  strengthen Concepts 1 and 5 — currently rendered with on-brand CSS art direction, not fake imagery.

---

## 7. Awaiting owner approval

- **$500 in-person option + travel terms** — intentionally absent from all pages until you approve
  the wording and how travel is charged. Nothing to undo; it was never added.

---

## 8. Form submission and lead collection

All five Christmas reservation forms submit to the same Formspree endpoint as the homepage quote form: `https://formspree.io/f/xrpqqbvq`. Each submission includes the visitor's name, email, phone, message, ad ID, page concept, page URL, and any available `utm_*`, `fbclid`, or `gclid` campaign values.

The pages show the inline thank-you message only after Formspree accepts the submission. Failed requests show an error and do not claim the information was collected. The `_gotcha` field provides a honeypot for basic bot filtering.

Submissions are collected in the existing homepage Formspree account. Configure notification recipients in that Formspree form's dashboard. The old `/api/reserve` function remains in the repository but these pages do not call it; no Resend API key is required for the Christmas forms.

Before paid traffic, submit a real test from each ad page and confirm entries appear in Formspree with the ad and attribution fields.

---

## 9. Free consultation booking link

The free consultation CTA on all five pages opens the same Calendly page used on `contact.html`:
`https://calendly.com/hello-legacyworks`. It is configured in `BOOKING_URL` in
`christmas/christmas.js`. The CTA is described as a free consultation without stating a duration.

---

## 10. Responsive & accessibility notes

- All five layouts collapse to a single column on small screens (breakpoints per page).
- Semantic landmarks (`nav`/`header`/`section`/`footer`), labelled form fields, visible focus
  outlines, `aria-live` status messages, and `prefers-reduced-motion` handling are in place.
- `noindex` is set on all Christmas pages so the drafts don't get indexed before launch.

---

## 11. How to preview locally

From the repo root, serve statically and open the router:

```
npx serve .      # or: python -m http.server 8080
```

Then visit `/christmas/?ad=1` through `/christmas/?ad=5`, `/christmas/?ad=1a` (unmapped), and `/christmas/` (overview). Reservation forms post to the homepage Formspree collection. A local preview needs network access for Formspree submissions.

> The legacy `/api/reserve` function is not used by the Christmas forms.
---

## 12. Launch checklist

Nothing below is done or verified yet. Each item is a hard gate before the pages go live.
The draft stays `noindex` on every Christmas page until these are settled and you decide to launch.

- [ ] **Five matching video URLs** — supply one real ad video per experience and paste into
      `VIDEO_MAP` (`ad=1`→`"1"`, … `ad=5`→`"5"`) in `christmas/christmas.js`. Verify each ad plays
      **its own** clip. (The separate **Sherry footage** ad is still not built — awaiting files.)
- [x] **Free consultation Calendly link** — uses the same calendar linked on `contact.html`.
- [ ] **`?ad=1a` mapping** — confirm the intended experience and set `AD_ALIASES["1a"]` in
      `christmas/christmas.js`. Until then `/christmas/?ad=1a` correctly shows "not mapped yet".
- [ ] **Formspree collection and notifications** — submit a real test from each ad page and confirm each entry includes the visitor details, ad ID, concept, page URL, and campaign values. Check recipient notifications in the Formspree dashboard.
- [ ] **Spam filtering for ad traffic** — confirm Formspree spam controls are enabled before paid traffic.
- [ ] **Conversion tracking** — none is installed. Do **not** add a Meta Pixel (or any analytics/ads
      tag) until a **confirmed Pixel ID** and a consent/privacy approach are provided. `fbclid`/`utm_*`
      are captured in Formspree fields — there is no pixel, no Conversions API, no analytics.
- [ ] **$500 in-person option** — owner-approved wording + travel terms before it is added anywhere.
- [ ] **Remove `noindex`** — only when the above are green and you've decided to launch. The
      `<meta name="robots" content="noindex">` tag is on all six Christmas pages.

---

## 13. Current status and remaining launch items

The Christmas reservation forms now post the visitor's name, email, phone, optional message, ad ID, page concept, page URL, and campaign values to the same Formspree endpoint as the homepage. Successful submissions show an inline thank-you message, matching the homepage form. The destination and Formspree response have not been verified with a live submission from this environment.

**Remaining items before ads launch:**
1. Supply and connect the real video URLs; the separate Sherry footage ad still needs its files and page.
2. Confirm the intended route for `?ad=1a`; `?ad=1b` is not built yet.
3. Submit test entries from each ad page and confirm the information appears in Formspree and expected notifications arrive.
4. Confirm spam filtering in Formspree before paid traffic.
5. Provide the confirmed Meta Pixel ID and consent approach if tracking is wanted.
6. Decide on the $500 in-person option and travel terms before adding that offer.
7. Remove `noindex` only when the pages are ready to launch.
