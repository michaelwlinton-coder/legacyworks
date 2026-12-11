/* ============================================================================
   LEGACYWORKS — Christmas reservation handler  (Cloudflare Pages Function)

   Route (automatic on Cloudflare Pages):  POST /api/reserve

   What it does
     - Receives a Christmas-session reservation from the landing pages.
     - Emails BOTH recipients server-side:
         hello@legacyworks.us  and  thomaszc4@gmail.com
     - Returns { ok: true } ONLY after the email provider accepts the send,
       so the page never shows a false "sent" confirmation.

   Secrets / config (set in the Cloudflare Pages project — never in code):
     RESEND_API_KEY   (secret)  required. Set with the provider below.
     RESEND_FROM      (var)     optional. A verified sender on your domain,
                                e.g. "LegacyWorks <christmas@legacyworks.us>".
                                Falls back to the constant below if unset.

   If RESEND_API_KEY is absent, this returns HTTP 503 + { error:"email_not_configured" }
   and the page shows its "not switched on yet" fallback — it does not pretend
   to have sent anything.

   See CHRISTMAS-HANDOFF.md for the full provider/domain setup steps.
   ============================================================================ */

// Fixed recipient list. Not caller-controllable.
const RECIPIENTS = ["hello@legacyworks.us", "thomaszc4@gmail.com"];
const DEFAULT_FROM = "LegacyWorks Christmas <christmas@legacyworks.us>";

// Reject anything larger than this. A legitimate reservation is well under 4 KB.
const MAX_BODY_BYTES = 16 * 1024;

const CONCEPT_LABELS = {
  "voice-at-the-table": "The Voice at the Table",
  "the-question": "The Question You Haven’t Asked",
  "a-gift-that-outlasts": "A Gift That Outlasts Christmas",
  "carry-their-story": "Carry Their Story into the New Year",
  "kept-like-a-painting": "A Story, Kept Like a Painting",
};

function json(data, status) {
  return new Response(JSON.stringify(data), {
    status: status || 200,
    headers: { "Content-Type": "application/json" },
  });
}

function clean(v, max) {
  if (v == null) return "";
  return String(v).replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, max || 2000);
}

function isEmail(s) {
  return typeof s === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s.trim());
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, function (c) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
  });
}

/* Best-effort abuse throttle. The PRIMARY throttle before paid traffic should be
   a Cloudflare Rate Limiting (WAF) rule on /api/reserve — see CHRISTMAS-HANDOFF.md.
   If a KV namespace is additionally bound as RATE_LIMIT, this enforces a per-IP
   hourly cap as a second layer. With no binding it is a no-op (never blocks). */
async function rateLimited(env, ip) {
  if (!env.RATE_LIMIT) return false;
  try {
    const key = "rl:reserve:" + ip + ":" + new Date().toISOString().slice(0, 13);
    const current = parseInt((await env.RATE_LIMIT.get(key)) || "0", 10);
    if (current >= 8) return true;
    await env.RATE_LIMIT.put(key, String(current + 1), { expirationTtl: 3700 });
    return false;
  } catch (e) {
    return false; // never fail a real submission because the throttle store hiccuped
  }
}

/* Read the request body with an upper bound on ACTUAL BYTES. Where the runtime
   exposes a stream, read incrementally and bail the moment the byte count exceeds
   maxBytes, so an oversized/hostile body is never fully buffered. Returns the raw
   bytes (Uint8Array) or { tooLarge: true }. */
async function readBounded(request, maxBytes) {
  const body = request.body;
  if (body && typeof body.getReader === "function") {
    const reader = body.getReader();
    const chunks = [];
    let total = 0;
    while (true) {
      const step = await reader.read();
      if (step.done) break;
      const chunk = step.value;
      total += chunk.byteLength;
      if (total > maxBytes) {
        try { await reader.cancel(); } catch (e) { /* ignore */ }
        return { tooLarge: true };
      }
      chunks.push(chunk);
    }
    const out = new Uint8Array(total);
    let off = 0;
    for (const c of chunks) { out.set(c, off); off += c.byteLength; }
    return { tooLarge: false, bytes: out };
  }
  // Fallback: buffer, then measure true byte length.
  const ab = await request.arrayBuffer();
  if (ab.byteLength > maxBytes) return { tooLarge: true };
  return { tooLarge: false, bytes: new Uint8Array(ab) };
}

export async function onRequestPost(context) {
  const { request, env } = context;

  // Reject oversized requests early, by header then by actual bytes.
  const declaredLen = parseInt(request.headers.get("content-length") || "0", 10);
  if (declaredLen && declaredLen > MAX_BODY_BYTES) {
    return json({ ok: false, error: "payload_too_large" }, 413);
  }

  // Per-IP throttle (second layer; see rateLimited + the handoff doc).
  const ip = request.headers.get("cf-connecting-ip") || "unknown";
  if (await rateLimited(env, ip)) {
    return json({ ok: false, error: "rate_limited" }, 429);
  }

  // Bounded read, enforcing the limit on ACTUAL BYTES (not UTF-16 string length).
  let read;
  try { read = await readBounded(request, MAX_BODY_BYTES); }
  catch { return json({ ok: false, error: "bad_request" }, 400); }
  if (read.tooLarge) return json({ ok: false, error: "payload_too_large" }, 413);

  let raw;
  try { raw = new TextDecoder("utf-8", { fatal: false }).decode(read.bytes); }
  catch { return json({ ok: false, error: "bad_request" }, 400); }

  let body;
  try { body = JSON.parse(raw); }
  catch { return json({ ok: false, error: "bad_request" }, 400); }

  // The JSON body must be a plain object (not null, an array, or a primitive).
  if (body === null || typeof body !== "object" || Array.isArray(body)) {
    return json({ ok: false, error: "bad_request" }, 400);
  }

  // Honeypot: a filled hidden field means a bot. Accept silently, send nothing.
  if (clean(body.website)) return json({ ok: true, note: "ignored" }, 200);

  const name = clean(body.name, 120);
  const email = clean(body.email, 200);
  const phone = clean(body.phone, 60);
  const message = clean(body.message, 3000);
  const ad = clean(body.ad, 20);
  const concept = clean(body.concept, 60);
  const page = clean(body.page, 300);

  // Campaign attribution (utm_*, fbclid, gclid) carried from the ad click.
  const attribution = (body.attribution && typeof body.attribution === "object" && !Array.isArray(body.attribution))
    ? body.attribution : {};
  const ATTR_KEYS = ["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content", "fbclid", "gclid"];
  const attrLines = ATTR_KEYS
    .map(function (k) { return [k, clean(attribution[k], 200)]; })
    .filter(function (x) { return x[1]; });

  if (!name) return json({ ok: false, error: "name_required" }, 400);
  if (!isEmail(email)) return json({ ok: false, error: "email_invalid" }, 400);

  // Email delivery must be configured. If not, be honest — do not fake success.
  if (!env.RESEND_API_KEY) {
    return json({ ok: false, error: "email_not_configured" }, 503);
  }

  const from = env.RESEND_FROM || DEFAULT_FROM;
  const conceptLabel = CONCEPT_LABELS[concept] || concept || "(unknown)";
  const subject = "New Christmas session reservation — " + name;

  const lines = [
    ["Name", name],
    ["Email", email],
    ["Phone", phone || "—"],
    ["Ad variant", ad || "—"],
    ["Experience", conceptLabel],
  ].concat(attrLines).concat([
    ["Landing page", page || "—"],
    ["Received", new Date().toISOString()],
  ]);

  const text =
    "New Christmas session reservation ($50 Christmas deal)\n\n" +
    lines.map(function (l) { return l[0] + ": " + l[1]; }).join("\n") +
    "\n\nMessage:\n" + (message || "(none)") +
    "\n\n— Sent from the LegacyWorks Christmas landing pages.";

  const html =
    '<div style="font-family:Inter,Arial,sans-serif;color:#1b2838;line-height:1.6">' +
    '<h2 style="font-family:Georgia,serif;font-weight:500">New Christmas session reservation</h2>' +
    '<p style="color:#5c6470;margin:0 0 1rem">$50 Christmas deal (normally $200) — one 30-minute video session.</p>' +
    '<table style="border-collapse:collapse">' +
    lines.map(function (l) {
      return '<tr><td style="padding:4px 14px 4px 0;color:#5c6470">' + escapeHtml(l[0]) +
        '</td><td style="padding:4px 0"><strong>' + escapeHtml(l[1]) + "</strong></td></tr>";
    }).join("") +
    "</table>" +
    '<p style="margin:1rem 0 0"><strong>Message</strong><br>' + (escapeHtml(message) || "(none)").replace(/\n/g, "<br>") + "</p>" +
    '<hr style="border:none;border-top:1px solid #e3ddd0;margin:1.5rem 0">' +
    '<p style="color:#9aa0a8;font-size:12px">Sent from the LegacyWorks Christmas landing pages. Reply to reach the customer directly.</p>' +
    "</div>";

  let resp;
  try {
    resp = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Authorization": "Bearer " + env.RESEND_API_KEY,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: from,
        to: RECIPIENTS,
        reply_to: email,
        subject: subject,
        text: text,
        html: html,
      }),
    });
  } catch (err) {
    return json({ ok: false, error: "send_failed" }, 502);
  }

  if (!resp.ok) {
    // Provider rejected the send (bad key, unverified domain, etc.).
    return json({ ok: false, error: "send_rejected" }, 502);
  }

  return json({ ok: true }, 200);
}

// Anything other than POST on this route.
export async function onRequest(context) {
  if (context.request.method === "POST") return onRequestPost(context);
  return json({ ok: false, error: "method_not_allowed" }, 405);
}
