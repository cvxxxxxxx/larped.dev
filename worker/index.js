import { studio, reply } from "./studio.js";
import { validHandle } from "../src/profile.ts";
const OWNER_BONUS = 200;
const DAY_MS = 86400000;
const COOKIE = "__Host-larped_view";
const LEGACY_COOKIE = "larped_cvx_view";
const MIN_AGE = 3500;
const MAX_AGE = 10 * 60 * 1000;
const encoder = new TextEncoder();
const hex = (bytes) =>
  Array.from(new Uint8Array(bytes), (x) =>
    x.toString(16).padStart(2, "0"),
  ).join("");
const random = () => hex(crypto.getRandomValues(new Uint8Array(16)));
const unhex = (s) =>
  Uint8Array.from(s.match(/../g) || [], (x) => parseInt(x, 16));
const countSQL = "SELECT total FROM profile_views WHERE profile = ?";
const secureHeaders = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy":
    "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
  "Strict-Transport-Security": "max-age=31536000",
  "Content-Security-Policy":
    "default-src 'self'; script-src 'self' https://accounts.google.com/gsi/client; style-src 'self' 'unsafe-inline' https://accounts.google.com/gsi/style; frame-src https://accounts.google.com/gsi/; font-src 'self' data:; img-src 'self' https:; media-src 'self' https:; connect-src 'self' https://accounts.google.com/gsi/; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
};
const jsonHeaders = {
  ...secureHeaders,
  "Cache-Control": "private, no-store, max-age=0",
  "Cross-Origin-Resource-Policy": "same-origin",
};
function json(data, status = 200, extra = {}) {
  return Response.json(data, { status, headers: { ...jsonHeaders, ...extra } });
}
function dayNumber() {
  return Math.floor(Date.now() / DAY_MS);
}
function getCookie(request, name) {
  return (
    (request.headers.get("Cookie") || "")
      .split(/;\s*/)
      .find((x) => x.startsWith(name + "="))
      ?.slice(name.length + 1) || ""
  );
}
function network(request) {
  // Use only the Cloudflare edge-provided client IP, never spoofable X-Forwarded-For.
  const ip = (request.headers.get("CF-Connecting-IP") || "")
    .trim()
    .toLowerCase();
  if (/^(?:\d{1,3}\.){3}\d{1,3}$/.test(ip)) {
    const parts = ip.split(".").map(Number);
    if (parts.every((n) => n >= 0 && n <= 255)) return `v4:${parts.join(".")}`;
  }
  if (!ip.includes(":") || !/^[0-9a-f:]+$/.test(ip)) return null;
  const chunks = ip.split("::");
  if (chunks.length > 2) return null;
  const left = chunks[0] ? chunks[0].split(":") : [],
    right = chunks[1] ? chunks[1].split(":") : [];
  const missing = 8 - left.length - right.length;
  if (
    (chunks.length === 1 && missing !== 0) ||
    (chunks.length === 2 && missing < 1)
  )
    return null;
  const parts = [...left, ...Array(missing).fill("0"), ...right];
  if (parts.length !== 8 || parts.some((x) => !/^[0-9a-f]{1,4}$/.test(x)))
    return null;
  // /64 grouping makes rotating IPv6 privacy addresses ineffective for view farming.
  return `v6:${parts
    .slice(0, 4)
    .map((x) => parseInt(x, 16).toString(16))
    .join(":")}`;
}
async function keyFor(env) {
  return crypto.subtle.importKey(
    "raw",
    encoder.encode(env.VIEW_SIGNING_KEY),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
}
async function sign(key, payload) {
  return hex(await crypto.subtle.sign("HMAC", key, encoder.encode(payload)));
}
async function validSignature(key, payload, signature) {
  return (
    /^[a-f0-9]{64}$/.test(signature) &&
    (await crypto.subtle.verify(
      "HMAC",
      key,
      unhex(signature),
      encoder.encode(payload),
    ))
  );
}
async function cookieSeen(request, key, day, PROFILE) {
  const parts = getCookie(
    request,
    PROFILE === "cvx" ? COOKIE : "__Secure-larped_view",
  ).split(".");
  return (
    parts.length === 3 &&
    parts[0] === String(day) &&
    /^[a-f0-9]{32}$/.test(parts[1]) &&
    (await validSignature(
      key,
      `seen:${PROFILE}:${parts[0]}.${parts[1]}`,
      parts[2],
    ))
  );
}
async function readCount(env, PROFILE) {
  const row = await env.DB.prepare(countSQL).bind(PROFILE).first();
  const recorded = Math.max(0, Number(row?.total) || 0);
  const ownerBonus = PROFILE === "cvx" ? OWNER_BONUS : 0;
  return { views: ownerBonus + recorded, recorded, ownerBonus };
}
function isBot(request) {
  const bm = request.cf?.botManagement;
  return (
    bm?.verifiedBot === true ||
    (typeof bm?.score === "number" && bm.score > 0 && bm.score < 10) ||
    !/\S/.test(request.headers.get("User-Agent") || "") ||
    /bot|crawler|spider|preview|headless|curl\b|wget\b|python-requests/i.test(
      request.headers.get("User-Agent") || "",
    )
  );
}
function browserOrigin(request, url) {
  const site = request.headers.get("Sec-Fetch-Site");
  if (site && site !== "same-origin") return false;
  return request.headers.get("Origin") === url.origin;
}
async function views(request, env, url, PROFILE) {
  if (!["GET", "POST"].includes(request.method))
    return json({ error: "Method not allowed" }, 405, { Allow: "GET, POST" });
  if (request.method === "POST" && !browserOrigin(request, url))
    return json({ error: "Forbidden" }, 403);
  try {
    const net = network(request),
      day = dayNumber();
    const proxy =
      request.cf?.country === "T1" ||
      (env.EXCLUDED_VIEW_ASNS || "")
        .split(",")
        .map((x) => x.trim())
        .includes(String(request.cf?.asn));
    if (!env.VIEW_SIGNING_KEY || !net || isBot(request) || proxy)
      return json(await readCount(env, PROFILE));
    const key = await keyFor(env);
    const networkKey = await sign(key, `network:${PROFILE}:${day}:${net}`);
    // Existing visitors and known network/day combinations only read the total.
    if (
      (await cookieSeen(request, key, day, PROFILE)) ||
      (PROFILE === "cvx" && getCookie(request, LEGACY_COOKIE) === "1")
    )
      return json(await readCount(env, PROFILE));
    if (request.method === "GET") {
      const existing = await env.DB.prepare(
        "SELECT 1 FROM view_events WHERE profile=? AND day=? AND network_key=?",
      )
        .bind(PROFILE, day, networkKey)
        .first();
      const count = await readCount(env, PROFILE);
      if (existing) return json(count);
      if (request.headers.get("Sec-Fetch-Site") !== "same-origin")
        return json(count);
      const payload = `${Date.now()}.${random()}`;
      const ticket = `${payload}.${await sign(key, `ticket:${PROFILE}:${networkKey}:${payload}`)}`;
      return json({ ...count, ticket });
    }
    const ticket = request.headers.get("X-Visit-Ticket") || "";
    if (!/^\d{13}\.[a-f0-9]{32}\.[a-f0-9]{64}$/.test(ticket))
      return json({ error: "Invalid visit ticket" }, 400);
    const [ts, nonce, mac] = ticket.split("."),
      age = Date.now() - Number(ts);
    if (
      age < MIN_AGE ||
      age > MAX_AGE ||
      !(await validSignature(
        key,
        `ticket:${PROFILE}:${networkKey}:${ts}.${nonce}`,
        mac,
      ))
    )
      return json({ error: "Expired or invalid visit ticket" }, 403);
    // Unique constraint + trigger make deduplication and increment atomic, even under concurrency.
    await env.DB.batch([
      env.DB.prepare(
        "INSERT OR IGNORE INTO view_events (profile,day,network_key) VALUES (?,?,?)",
      ).bind(PROFILE, day, networkKey),
      env.DB.prepare("DELETE FROM view_events WHERE profile=? AND day<?").bind(
        PROFILE,
        day - 6,
      ),
    ]);
    const payload = `${day}.${random()}`;
    const cookie = `${payload}.${await sign(key, `seen:${PROFILE}:${payload}`)}`;
    return json(await readCount(env, PROFILE), 200, {
      "Set-Cookie": `${PROFILE === "cvx" ? COOKIE : "__Secure-larped_view"}=${cookie}; Max-Age=86400; Path=${PROFILE === "cvx" ? "/" : "/api/views/" + PROFILE}; HttpOnly; Secure; SameSite=Strict`,
    });
  } catch (error) {
    console.error("View service unavailable", error?.name || "Error");
    return json({ error: "Counter temporarily unavailable" }, 503);
  }
}
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith("/api/")) {
      try {
        const key = network(request) || "unknown";
        if (!(await env.API_LIMIT.limit({ key })).success)
          return reply({ error: "Zbyt wiele żądań. Spróbuj za minutę." }, 429, {
            "Retry-After": "60",
          });
        if (request.method !== "GET") {
          if (!browserOrigin(request, url))
            return reply({ error: "Niedozwolone źródło." }, 403);
          if (!(await env.WRITE_LIMIT.limit({ key })).success)
            return reply({ error: "Spróbuj ponownie za minutę." }, 429, {
              "Retry-After": "60",
            });
        }
        if (url.pathname.startsWith("/api/views/")) {
          const handle = url.pathname.slice(11);
          if (
            !validHandle(handle) ||
            !(await env.DB.prepare(
              "SELECT 1 FROM profiles WHERE handle=? AND hidden=0",
            )
              .bind(handle)
              .first())
          )
            return reply({ error: "Brak profilu." }, 404);
          return views(request, env, url, handle);
        }
        return await studio(request, env, url);
      } catch (error) {
        if (error instanceof Response) return error;
        console.error("API unavailable", error?.name);
        return reply({ error: "Usługa chwilowo niedostępna." }, 503);
      }
    }
    if (!["GET", "HEAD"].includes(request.method))
      return new Response(null, {
        status: 405,
        headers: { Allow: "GET, HEAD" },
      });
    if (url.pathname === "/")
      return Response.redirect(url.origin + "/cvx/", 302);
    const slug = url.pathname.replace(/^\/+|\/+$/g, "");
    const app = validHandle(slug);
    const response = await env.ASSETS.fetch(
      app
        ? new Request(new URL(slug === "cvx" ? "/cvx/" : "/", url), request)
        : request,
    );
    const headers = new Headers(response.headers);
    for (const [name, value] of Object.entries(secureHeaders))
      headers.set(name, value);
    headers.set("Cross-Origin-Opener-Policy", "same-origin-allow-popups");
    return new Response(response.body, { status: response.status, headers });
  },
};
