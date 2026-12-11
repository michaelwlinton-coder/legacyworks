# LegacyWorks — Christmas Ad Landing Pages (DRAFT)

**Status:** local draft only. Nothing deployed, published, or committed.
**Built:** 2026-12-11.

Five art-directed Christmas ad experiences for the $50 session offer, plus a
query-param router, a server-side reservation email handler, and this handoff.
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
| `christmas/christmas.js` | **All operator config** + behavior (routing, video, reserve form, 15-min gating). |
| `functions/api/reserve.js` | Cloudflare Pages Function: emails reservations to both recipients. |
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
  so refreshes and direct links stay in-variant and **campaign attribution is captured and included
  in the reservation email** (the function adds any present `utm_*` / `fbclid` / `gclid` as email rows).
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

## 8. Reservation email — what works and what you must configure

**Requirement:** each reservation must reach **hello@legacyworks.us** and **thomaszc4@gmail.com**,
with no email credentials in browser code, and no false "sent" confirmation.

**What's implemented (`functions/api/reserve.js`):** a Cloudflare Pages Function at `POST /api/reserve`
that emails **both** recipients server-side via **Resend**. The two recipient addresses are hard-coded
in the function (addresses aren't secrets) and are **not caller-controllable**; the API key is read
from an environment secret and never exposed to the browser.

**Request hardening (in place):**
- Rejects oversized requests: first by the `Content-Length` header, then by a **bounded stream read**
  that caps **actual bytes** at 16 KB (an oversized body is never fully buffered) → HTTP 413.
- Requires the JSON body to be a plain object (rejects `null`, arrays, and primitives) → HTTP 400.
- Blocks bot submissions with a honeypot field.
- Best-effort per-IP hourly throttle **if** a KV namespace is bound as `RATE_LIMIT` (no-op otherwise).

**Throttle before paid traffic (ACTION REQUIRED):** add a **Cloudflare Rate Limiting (WAF) rule** on
the `/api/reserve` path in the dashboard (e.g. N requests per IP per minute) as the primary throttle.
Optionally also bind a KV namespace named `RATE_LIMIT` to the Pages project for the in-function second
layer, and/or add a Turnstile challenge. The in-function throttle alone is best-effort and not a
substitute for the WAF rule.

**Honest success state:** the page shows "request received" **only** when the function returns
`{ ok: true }` after the provider accepts the send. If email isn't configured yet, the function returns
HTTP 503 and the page says requests *"aren't switched on yet, so nothing was sent"* and points to
`hello@legacyworks.us` / the phone number. It never claims an email went out when it didn't.

> **Not live yet.** No email provider, domain verification, API key, or rate-limiting rule is
> configured or verified. Until §12 is complete, treat all integrations as **not live**.

**Setup still required (you / whoever owns the Cloudflare account):**
1. Create a **Resend** account (resend.com) and **verify the `legacyworks.us` domain** (DNS records).
2. In the **Cloudflare Pages project** for the main site → Settings → Environment variables:
   - add secret **`RESEND_API_KEY`** = your Resend API key;
   - optionally add **`RESEND_FROM`** = `LegacyWorks <christmas@legacyworks.us>` (must be on the verified domain).
3. Pages Functions activate automatically because a `/functions` directory now exists — deploying
   the site publishes `/api/reserve`. (No `wrangler.toml` needed for the Pages site.)

**Alternative if you'd rather not run a provider:** point the reservation form at a **Formspree**
form (the homepage already uses Formspree → `hello@legacyworks.us`) and add `thomaszc4@gmail.com`
as a second recipient in the Formspree dashboard — note that **multiple recipients require a paid
Formspree plan.** To switch, set `RESERVE_ENDPOINT` in `christmas.js` to the Formspree form URL.
I did **not** change the existing homepage form.

---

## 9. Free 15-minute consultation — needs a verified URL

The pages reference a **free 15-minute call** as something **separate from the paid $50 session**,
but the control is **hidden until a real 15-minute booking URL exists.** The current site booking is
a **30-minute** Calendly event (`calendly.com/hello-legacyworks/30min`), which must **not** be
labelled as 15 minutes — so I left it unconfigured rather than mislabel it.

➡️ Set `BOOKING_15MIN_URL` in `christmas.js` to the verified 15-minute Calendly URL. The
"Book a free 15-minute call" link then appears automatically on all five pages. Until then it stays hidden.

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

Then visit `/christmas/?ad=1` … `?ad=5`, `/christmas/?ad=1a` (shows the unmapped notice),
and `/christmas/` (overview). The reservation form will show the "not switched on yet" message
until `RESEND_API_KEY` is set — that's expected and correct.

> Note: `/api/reserve` runs only under Cloudflare Pages (`npx wrangler pages dev .`), not a plain
> static server. Under a plain static server the form will report it couldn't send — by design.

---

## 12. Launch checklist

Nothing below is done or verified yet. Each item is a hard gate before the pages go live.
The draft stays `noindex` on every Christmas page until these are settled and you decide to launch.

- [ ] **Five matching video URLs** — supply one real ad video per experience and paste into
      `VIDEO_MAP` (`ad=1`→`"1"`, … `ad=5`→`"5"`) in `christmas/christmas.js`. Verify each ad plays
      **its own** clip. (The separate **Sherry footage** ad is still not built — awaiting files.)
- [ ] **Verified 15-minute booking URL** — set `BOOKING_15MIN_URL` in `christmas/christmas.js` to a
      confirmed **15-minute** event. Do **not** use the existing 30-minute Calendly event. Until set,
      the free-call CTA stays hidden.
- [ ] **`?ad=1a` mapping** — confirm the intended experience and set `AD_ALIASES["1a"]` in
      `christmas/christmas.js`. Until then `/christmas/?ad=1a` correctly shows "not mapped yet".
- [ ] **Email provider + domain + API key** — create the Resend account, **verify `legacyworks.us`**
      (DNS), set the **`RESEND_API_KEY`** secret (and optional `RESEND_FROM`) in the Pages project.
      Send a real test and confirm it arrives at **both** hello@legacyworks.us and thomaszc4@gmail.com.
- [ ] **Abuse throttle** — add the Cloudflare Rate Limiting (WAF) rule on `/api/reserve`
      (optionally bind `RATE_LIMIT` KV / add Turnstile) before any paid ad traffic.
- [ ] **Conversion tracking** — none is installed. Do **not** add a Meta Pixel (or any analytics/ads
      tag) until a **confirmed Pixel ID** and a consent/privacy approach are provided. `fbclid`/`utm_*`
      are captured for email attribution only — there is no pixel, no Conversions API, no analytics.
- [ ] **$500 in-person option** — owner-approved wording + travel terms before it is added anywhere.
- [ ] **Remove `noindex`** — only when the above are green and you've decided to launch. The
      `<meta name="robots" content="noindex">` tag is on all six Christmas pages.

---

## 13. Changes in this revision & remaining blockers

**Changed in the latest revision (local draft only — no deploy, commit, or edits to existing site pages):**
- `christmas/christmas.js` — the router now preserves **all** query parameters through the redirect
  (`ad`, `fbclid`, `utm_*`, `gclid`), not just `ad`; the reservation payload now carries a
  `collectAttribution()` object so campaign attribution reaches the email.
- `functions/api/reserve.js` — body-size limit is now enforced on **actual bytes** via a **bounded
  stream read** (`readBounded`) that stops before fully buffering an oversized body; the email now
  includes any `utm_*` / `fbclid` / `gclid` rows. Recipient list still fixed; credentials server-side.
- `CHRISTMAS-HANDOFF.md` — documented full-param preservation + email attribution, the bounded
  actual-byte cap, a conversion-tracking gate (Meta Pixel **not** added), and this summary.
- `?ad=1a` left **unmapped** (unchanged) — still awaiting your confirmation; no guess.

**Remaining launch blockers (all owner/config inputs — nothing more to build without them):**
1. Five ad video URLs (+ the separate **Sherry** ad files, if that version is wanted).
2. Verified **15-minute** booking URL.
3. `?ad=1a` mapping confirmation.
4. **Resend** account + `legacyworks.us` domain verification + `RESEND_API_KEY` secret, then a
   verified test delivery to **both** recipients. **Required before launch.**
5. **Cloudflare Rate Limiting rule** on `/api/reserve`. **Required before paid traffic/launch.**
6. Owner-approved $500 in-person wording + travel terms.
7. Conversion tracking: confirmed **Meta Pixel ID** (+ consent approach) if conversion tracking is wanted.

**No integration is live or verified.** Email delivery, video playback, the 15-minute CTA, rate
limiting, and conversion tracking are all implemented-but-inactive (or intentionally absent, for the
Pixel) pending the inputs above.
