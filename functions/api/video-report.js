/* ============================================================================
   LEGACYWORKS — family library "Report a problem" handler (Cloudflare Pages Function)

   Route: POST /api/video-report   (used by the family library test pages)

   What it does
     - Receives one report from a viewer: which story, which family, the moment in
       the video, what looks off, and an optional note.
     - Emails it to Thomas only, server-side, so the fix can be made and the video
       replaced in Bunny under the same video ID (the library then shows the fix).
     - Returns { ok: true } ONLY after the email provider accepts the send.

   Config (set in the Cloudflare Pages project, never in code):
     RESEND_API_KEY  (secret) required: a Resend key from Thomas's account, "Sending access" only,
                     limited to notifications.auroradonate.com. Set it for Preview and Production.
     RESEND_FROM     (var)    optional verified sender.
   With no key it answers 503 { error: "email_not_configured" } and the page says
   the report didn't send. It never pretends a report went through.
   ============================================================================ */

const RECIPIENTS = ["thomaszc4@gmail.com"];
const DEFAULT_FROM = "Legacy Works Library <library@notifications.auroradonate.com>"; // verified in Thomas's Resend (Dec 26)
const MAX_BODY_BYTES = 8 * 1024;
const FAMILIES = ["The Linton Family", "The Christian Family", "The Brian Family"];
const KINDS = ["Wrong name or word", "Picture looks off", "Sound problem", "Something else", ""];

function json(data, status) {
  return new Response(JSON.stringify(data), { status: status || 200, headers: { "Content-Type": "application/json" } });
}
function clean(v, max) {
  if (v == null) return "";
  return String(v).replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, max || 500);
}
function cleanNote(v) {
  if (v == null) return "";
  return String(v).replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, " ").trim().slice(0, 1500);
}
function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
async function rateLimited(env, ip) {
  if (!env.RATE_LIMIT) return false;
  try {
    const key = "rl:vreport:" + ip + ":" + new Date().toISOString().slice(0, 13);
    const n = parseInt((await env.RATE_LIMIT.get(key)) || "0", 10);
    if (n >= 20) return true;
    await env.RATE_LIMIT.put(key, String(n + 1), { expirationTtl: 3700 });
    return false;
  } catch (e) { return false; }
}

export async function onRequestPost({ request, env }) {
  const len = parseInt(request.headers.get("content-length") || "0", 10);
  if (len > MAX_BODY_BYTES) return json({ ok: false, error: "payload_too_large" }, 413);
  const ip = request.headers.get("cf-connecting-ip") || "unknown";
  if (await rateLimited(env, ip)) return json({ ok: false, error: "rate_limited" }, 429);

  let raw;
  try { raw = await request.text(); } catch (e) { return json({ ok: false, error: "bad_request" }, 400); }
  if (new TextEncoder().encode(raw).byteLength > MAX_BODY_BYTES) return json({ ok: false, error: "payload_too_large" }, 413);
  let b;
  try { b = JSON.parse(raw); } catch (e) { return json({ ok: false, error: "bad_request" }, 400); }
  if (!b || typeof b !== "object" || Array.isArray(b)) return json({ ok: false, error: "bad_request" }, 400);

  const family = clean(b.family, 80);
  const story = clean(b.story, 200);
  const teller = clean(b.teller, 120);
  const video = clean(b.video, 40);
  const kind = clean(b.kind, 40);
  const note = cleanNote(b.note);
  const page = clean(b.page, 200);
  const at = Math.max(0, Math.min(36000, parseInt(b.at, 10) || 0));

  if (!FAMILIES.includes(family)) return json({ ok: false, error: "bad_request" }, 400);
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(video)) return json({ ok: false, error: "bad_request" }, 400);
  if (!KINDS.includes(kind)) return json({ ok: false, error: "bad_request" }, 400);
  if (!story) return json({ ok: false, error: "bad_request" }, 400);
  // Thomas, Dec 26: a typed description of what is wrong is required; a tapped kind alone is not enough
  if ((note.match(/[\p{L}\p{N}]/gu) || []).length < 6 || !/\p{L}{2,}/u.test(note)) return json({ ok: false, error: "description_required" }, 400);

  if (!env.RESEND_API_KEY) return json({ ok: false, error: "email_not_configured" }, 503);

  const t = Math.floor(at / 60) + ":" + String(at % 60).padStart(2, "0");
  const lines = [
    ["Family", family], ["Story", story], ["Told by", teller || "-"], ["At", t + " into the video"],
    ["What looks off", kind || "-"], ["Bunny video ID", video], ["Page", page || "-"], ["Received", new Date().toISOString()],
  ];
  const gist = note.replace(/\s+/g, " ").slice(0, 60) + (note.length > 60 ? "…" : "");
  const subject = "Video report: " + story + " at " + t + ": \"" + gist + "\"";
  const text = "WHAT'S WRONG (in the viewer's words):\n" + note + "\n\n" +
    lines.map(l => l[0] + ": " + l[1]).join("\n") +
    "\n\nThe story's notes, transcript and edit files are in Drive under the family's story folder.";
  const html = '<div style="font-family:Inter,Arial,sans-serif;color:#1b2838;line-height:1.6">' +
    '<h2 style="font-family:Georgia,serif;font-weight:500">Video report</h2>' +
    '<div style="background:#fff4d6;border-left:5px solid #c98a12;padding:12px 16px;margin:0 0 16px;font-size:17px"><div style="font-size:13px;color:#7a5a12;text-transform:uppercase;letter-spacing:.04em">What\'s wrong, in the viewer\'s words</div>' + escapeHtml(note).replace(/\n/g, "<br>") + '</div><table style="border-collapse:collapse">' +
    lines.map(l => '<tr><td style="padding:4px 14px 4px 0;color:#5c6470">' + escapeHtml(l[0]) + '</td><td><strong>' + escapeHtml(l[1]) + '</strong></td></tr>').join("") +
    '</table></div>';

  let resp;
  try {
    resp = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { "Authorization": "Bearer " + env.RESEND_API_KEY, "Content-Type": "application/json" },
      body: JSON.stringify({ from: env.RESEND_FROM || DEFAULT_FROM, to: RECIPIENTS, subject, text, html }),
    });
  } catch (e) { return json({ ok: false, error: "send_failed" }, 502); }
  if (!resp.ok) return json({ ok: false, error: "send_rejected" }, 502);
  return json({ ok: true }, 200);
}

export async function onRequest(ctx) {
  if (ctx.request.method === "POST") return onRequestPost(ctx);
  return json({ ok: false, error: "method_not_allowed" }, 405);
}
