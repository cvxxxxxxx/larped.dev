import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync, readdirSync } from "node:fs";
import { createHash, randomBytes } from "node:crypto";
import { SignJWT, generateKeyPair, exportJWK } from "jose";
import worker from "../worker/index.js";
import { emptyProfile } from "../src/profile.ts";

function fixture() {
  const sql = new DatabaseSync(":memory:");
  for (const name of readdirSync("drizzle")
    .filter((x) => x.endsWith(".sql"))
    .sort())
    sql.exec(readFileSync("drizzle/" + name, "utf8"));
  const db = {
    prepare(query) {
      return {
        bind(...args) {
          const stmt = sql.prepare(query);
          return {
            first: () => stmt.get(...args),
            run: () => ({ meta: stmt.run(...args) }),
          };
        },
      };
    },
    batch(statements) {
      sql.exec("BEGIN");
      try {
        const results = statements.map((x) => x.run());
        sql.exec("COMMIT");
        return results;
      } catch (e) {
        sql.exec("ROLLBACK");
        throw e;
      }
    },
  };
  const limiter = { limit: () => ({ success: true }) };
  const env = {
    DB: db,
    API_LIMIT: limiter,
    WRITE_LIMIT: limiter,
    GOOGLE_CLIENT_ID: "test-client",
    VIEW_SIGNING_KEY: "test-only",
    EXCLUDED_VIEW_ASNS: "64512",
  };
  const base = "https://studio.example";
  function request(
    path,
    method = "GET",
    data,
    cookie = "",
    extra = {},
    cf = {},
  ) {
    const req = new Request(base + "/api/" + path, {
      method,
      headers: {
        "Content-Type": "application/json",
        Origin: base,
        Cookie: cookie,
        "User-Agent": "Mozilla/5.0",
        "Sec-Fetch-Site": "same-origin",
        "CF-Connecting-IP": "192.0.2.1",
        ...extra,
      },
      body: data === undefined ? undefined : JSON.stringify(data),
    });
    Object.defineProperty(req, "cf", { value: cf });
    return worker.fetch(req, env);
  }
  function session(subject, admin = 0) {
    const token = randomBytes(32).toString("hex");
    sql
      .prepare("INSERT INTO sessions VALUES (?,?,?,?)")
      .run(
        createHash("sha256").update(token).digest("hex"),
        subject,
        admin,
        Math.floor(Date.now() / 1000) + 3600,
      );
    return "__Host-larped_session=" + token;
  }
  return { sql, env, request, session };
}

test("Google login verifies an ID token, consumes the browser challenge once and revokes the session on logout", async (t) => {
  const { request } = fixture();
  const keys = await generateKeyPair("RS256");
  const jwk = {
    ...(await exportJWK(keys.publicKey)),
    kid: "fixture",
    alg: "RS256",
  };
  t.mock.method(globalThis, "fetch", async (url) => {
    assert.equal(String(url), "https://www.googleapis.com/oauth2/v3/certs");
    return Response.json({ keys: [jwk] });
  });
  const challenge = await request("auth/start", "POST", {});
  const { nonce } = await challenge.json();
  const challengeCookie = challenge.headers.getSetCookie()[0].split(";")[0];
  const token = await new SignJWT({
    nonce,
    email: "member@example.org",
    email_verified: true,
  })
    .setProtectedHeader({ alg: "RS256", kid: "fixture" })
    .setIssuer("https://accounts.google.com")
    .setAudience("test-client")
    .setSubject("member-1")
    .setIssuedAt()
    .setExpirationTime("5m")
    .sign(keys.privateKey);
  const login = await request(
    "auth/google",
    "POST",
    { credential: token },
    challengeCookie,
  );
  assert.equal(login.status, 200);
  const session = login.headers.getSetCookie()[0].split(";")[0];
  assert.deepEqual(
    await (await request("me", "GET", undefined, session)).json(),
    { signedIn: true, admin: false, record: null },
  );
  assert.equal(
    (
      await request(
        "auth/google",
        "POST",
        { credential: token },
        challengeCookie,
      )
    ).status,
    401,
  );
  assert.equal((await request("logout", "POST", {}, session)).status, 200);
  assert.deepEqual(
    await (await request("me", "GET", undefined, session)).json(),
    { signedIn: false },
  );
});

test("profile ownership, unique handles, concurrent edits and moderation", async () => {
  const { request, session } = fixture();
  const alice = session("alice"),
    bob = session("bob"),
    admin = session("owner", 1);
  const initial = {
    handle: "alice",
    profile: { ...emptyProfile, name: "Alice" },
    revision: null,
  };
  assert.equal((await request("me", "PUT", initial)).status, 401);
  assert.equal((await request("me", "PUT", initial, alice)).status, 200);
  assert.equal((await request("me", "PUT", initial, bob)).status, 409);
  const update = {
    ...initial,
    profile: { ...initial.profile, bio: "new bio" },
    revision: 1,
  };
  assert.equal((await request("me", "PUT", update, bob)).status, 409);
  assert.equal((await request("me", "PUT", update, alice)).status, 200);
  assert.equal((await request("me", "PUT", update, alice)).status, 409);
  assert.equal(
    (await (await request("profiles/alice")).json()).profile.bio,
    "new bio",
  );
  assert.equal(
    (
      await request(
        "admin/visibility",
        "POST",
        { handle: "alice", hidden: true },
        alice,
      )
    ).status,
    403,
  );
  assert.equal(
    (
      await request(
        "admin/visibility",
        "POST",
        { handle: "alice", hidden: true },
        admin,
      )
    ).status,
    200,
  );
  assert.equal((await request("profiles/alice")).status, 404);
  assert.equal((await request("views/alice")).status, 404);
  await request(
    "admin/visibility",
    "POST",
    { handle: "alice", hidden: false },
    admin,
  );
  assert.equal((await request("profiles/alice")).status, 200);
});

test("counter preserves the owner's count, excludes known proxy signals and deduplicates per profile", async (t) => {
  const { request, sql, session } = fixture();
  await request(
    "me",
    "PUT",
    { handle: "member", profile: emptyProfile, revision: null },
    session("member"),
  );
  const initial = await (await request("views/cvx")).json();
  assert.equal(initial.views, 200);
  assert.ok(initial.ticket);
  for (const cf of [{ country: "T1" }, { asn: 64512 }]) {
    const data = await (
      await request("views/member", "GET", undefined, "", {}, cf)
    ).json();
    assert.equal(data.views, 0);
    assert.equal(data.ticket, undefined);
  }
  const visit = await (await request("views/member")).json();
  const later = Date.now() + 4200;
  t.mock.method(Date, "now", () => later);
  const submit = () =>
    request("views/member", "POST", undefined, "", {
      "X-Visit-Ticket": visit.ticket,
    });
  assert.equal((await (await submit()).json()).views, 1);
  assert.equal((await (await submit()).json()).views, 1);
  assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM view_events").get().n, 1);
});
