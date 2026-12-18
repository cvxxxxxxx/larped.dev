import { createRemoteJWKSet, jwtVerify } from "jose";
import {
  cvxProfile,
  emptyProfile,
  reserved,
  validHandle,
  validateProfile,
} from "../src/profile.ts";

const googleKeys = createRemoteJWKSet(
  new URL("https://www.googleapis.com/oauth2/v3/certs"),
);
const adminEmailDigest =
  "a1af4747ad32ad582320e2340b134dc2d3938fc1d0a56e46e906255ff88d2fc8";
const sessionName = "__Host-larped_session";
const nonceName = "__Host-larped_login";
const sessionAge = 7 * 86400;
const now = () => Math.floor(Date.now() / 1000);
const bytesHex = (bytes) =>
  Array.from(new Uint8Array(bytes), (x) =>
    x.toString(16).padStart(2, "0"),
  ).join("");
const randomToken = () => bytesHex(crypto.getRandomValues(new Uint8Array(32)));
const digest = async (text) =>
  bytesHex(
    await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)),
  );
const cookie = (key, value, age) =>
  key +
  "=" +
  value +
  "; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=" +
  age;
function readCookie(request, name) {
  return (
    (request.headers.get("Cookie") || "")
      .split(/;\s*/)
      .find((x) => x.startsWith(name + "="))
      ?.slice(name.length + 1) || ""
  );
}
export function reply(data, status = 200, extra = {}) {
  return Response.json(data, {
    status,
    headers: {
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "Cross-Origin-Resource-Policy": "same-origin",
      ...extra,
    },
  });
}
const fail = (status, error) => reply({ error }, status);
async function body(request) {
  if (request.headers.get("Content-Type")?.split(";")[0] !== "application/json")
    throw fail(415, "Wymagany JSON.");
  const reader = request.body?.getReader();
  if (!reader) throw fail(400, "Brak danych.");
  const decoder = new TextDecoder();
  let length = 0,
    text = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    length += value.byteLength;
    if (length > 100000) {
      await reader.cancel();
      throw fail(413, "Za dużo danych.");
    }
    text += decoder.decode(value, { stream: true });
  }
  try {
    const data = JSON.parse(text + decoder.decode());
    if (!data || typeof data !== "object" || Array.isArray(data)) throw Error();
    return data;
  } catch {
    throw fail(400, "Nieprawidłowe dane.");
  }
}
function unpack(row) {
  return {
    handle: row.handle,
    revision: row.revision,
    hidden: Boolean(row.hidden),
    profile: {
      ...(row.handle === "cvx" ? cvxProfile : emptyProfile),
      ...JSON.parse(row.content),
    },
  };
}
async function authenticate(request, db) {
  const token = readCookie(request, sessionName);
  if (!/^[a-f0-9]{64}$/.test(token)) return null;
  return db
    .prepare("SELECT subject,admin FROM sessions WHERE digest=? AND expires>?")
    .bind(await digest(token), now())
    .first();
}
export async function studio(request, env, url) {
  const path = url.pathname;
  const method = request.method;
  const db = env.DB;
  if (path === "/api/auth/start" && method === "POST") {
    if (!env.GOOGLE_CLIENT_ID)
      return fail(503, "Logowanie Google czeka na konfigurację.");
    const nonce = randomToken();
    await db.batch([
      db.prepare("DELETE FROM login_challenges WHERE expires<=?").bind(now()),
      db
        .prepare("INSERT INTO login_challenges VALUES (?,?)")
        .bind(nonce, now() + 600),
    ]);
    return reply({ clientId: env.GOOGLE_CLIENT_ID, nonce }, 200, {
      "Set-Cookie": cookie(nonceName, nonce, 600),
    });
  }
  if (path === "/api/auth/google" && method === "POST") {
    const nonce = readCookie(request, nonceName);
    const { credential } = await body(request);
    if (
      !env.GOOGLE_CLIENT_ID ||
      !/^[a-f0-9]{64}$/.test(nonce) ||
      typeof credential !== "string" ||
      credential.length > 10000
    )
      return fail(401, "Rozpocznij logowanie ponownie.");
    let claims;
    try {
      ({ payload: claims } = await jwtVerify(credential, googleKeys, {
        algorithms: ["RS256"],
        audience: env.GOOGLE_CLIENT_ID,
        issuer: ["accounts.google.com", "https://accounts.google.com"],
        requiredClaims: ["exp", "iat", "nonce", "sub", "email"],
      }));
    } catch {
      return fail(401, "Google nie potwierdził logowania.");
    }
    if (
      claims.nonce !== nonce ||
      claims.email_verified !== true ||
      typeof claims.email !== "string" ||
      typeof claims.sub !== "string" ||
      !claims.sub
    )
      return fail(401, "Niepotwierdzone konto Google.");
    const consumed = await db
      .prepare("DELETE FROM login_challenges WHERE nonce=? AND expires>?")
      .bind(nonce, now())
      .run();
    if (!consumed.meta.changes) return fail(401, "Sesja logowania wygasła.");
    const admin = Number(
      (await digest(claims.email.toLowerCase())) === adminEmailDigest,
    );
    const token = randomToken();
    const statements = [
      db.prepare("DELETE FROM sessions WHERE expires<=?").bind(now()),
      db
        .prepare("INSERT INTO sessions VALUES (?,?,?,?)")
        .bind(await digest(token), claims.sub, admin, now() + sessionAge),
    ];
    if (admin)
      statements.push(
        db
          .prepare(
            "UPDATE profiles SET owner=? WHERE handle='cvx' AND owner IS NULL",
          )
          .bind(claims.sub),
      );
    await db.batch(statements);
    const response = reply({ ok: true });
    response.headers.append(
      "Set-Cookie",
      cookie(sessionName, token, sessionAge),
    );
    response.headers.append("Set-Cookie", cookie(nonceName, "", 0));
    return response;
  }
  if (path === "/api/logout" && method === "POST") {
    await db
      .prepare("DELETE FROM sessions WHERE digest=?")
      .bind(await digest(readCookie(request, sessionName)))
      .run();
    return reply({ ok: true }, 200, {
      "Set-Cookie": cookie(sessionName, "", 0),
    });
  }
  if (path.startsWith("/api/profiles/") && method === "GET") {
    const handle = path.slice(14);
    if (!validHandle(handle)) return fail(404, "Brak profilu.");
    const row = await db
      .prepare(
        "SELECT handle,content,revision,hidden FROM profiles WHERE handle=? AND hidden=0",
      )
      .bind(handle)
      .first();
    return row ? reply(unpack(row)) : fail(404, "Brak profilu.");
  }
  const session = await authenticate(request, db);
  if (path === "/api/me" && method === "GET") {
    if (!session) return reply({ signedIn: false });
    const row = await db
      .prepare("SELECT * FROM profiles WHERE owner=?")
      .bind(session.subject)
      .first();
    return reply({
      signedIn: true,
      admin: Boolean(session.admin),
      record: row ? unpack(row) : null,
    });
  }
  if (!session) return fail(401, "Zaloguj się, aby zapisać profil.");
  if (path === "/api/me" && method === "PUT") {
    const { handle, profile, revision } = await body(request);
    if (
      typeof handle !== "string" ||
      !validHandle(handle) ||
      (reserved.has(handle) && !(session.admin && handle === "cvx"))
    )
      return fail(400, "Wybierz wolny nick (2–24 znaki: a–z, cyfry, _ lub -).");
    const error = validateProfile(profile);
    if (error) return fail(400, error);
    const content = JSON.stringify(
      Object.fromEntries(
        Object.keys(emptyProfile).map((key) => [
          key,
          key === "links"
            ? profile.links.map(({ label, url }) => ({ label, url }))
            : profile[key],
        ]),
      ),
    );
    let result;
    if (revision === null) {
      result = await db
        .prepare(
          "INSERT OR IGNORE INTO profiles (owner,handle,content,revision) VALUES (?,?,?,1)",
        )
        .bind(session.subject, handle, content)
        .run();
    } else {
      if (!Number.isSafeInteger(revision) || revision < 0)
        return fail(400, "Nieprawidłowa wersja.");
      result = await db
        .prepare(
          "UPDATE profiles SET content=?,revision=revision+1 WHERE owner=? AND handle=? AND revision=? AND hidden=0",
        )
        .bind(content, session.subject, handle, revision)
        .run();
    }
    if (!result.meta.changes)
      return fail(
        409,
        revision === null
          ? "Nick lub konto ma już profil."
          : "Profil zmienił się lub jest ukryty. Odśwież panel przed zapisem.",
      );
    return reply({ revision: (revision ?? 0) + 1 });
  }
  if (path === "/api/admin/visibility" && method === "POST") {
    if (!session.admin) return fail(403, "Brak uprawnień.");
    const { handle, hidden } = await body(request);
    if (!validHandle(handle) || handle === "cvx" || typeof hidden !== "boolean")
      return fail(400, "Nieprawidłowy profil.");
    const result = await db
      .prepare(
        "UPDATE profiles SET hidden=?,revision=revision+1 WHERE handle=?",
      )
      .bind(Number(hidden), handle)
      .run();
    return result.meta.changes
      ? reply({ ok: true })
      : fail(404, "Brak profilu.");
  }
  return fail(404, "Brak zasobu.");
}
