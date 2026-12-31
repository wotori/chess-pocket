import assert from "node:assert/strict";
import { origin, previousOrigin, movedPage } from "../shared/domains.ts";
import worker from "../server/worker.ts";
import { call, db } from "./fixture.ts";
const cookie = (r: Response) => r.headers.getSetCookie().at(-1)!.split(";")[0];
async function login(query: string, destination: string) {
  const start = await call("login" + query);
  assert.match(
    start.headers.get("set-cookie")!,
    /Secure; HttpOnly; SameSite=Lax/,
  );
  const auth = new URL(start.headers.get("location")!);
  const params = auth.searchParams;
  assert.equal(auth.origin, "https://zhong.ekza.io");
  assert.equal(
    params.get("redirect_uri"),
    origin + "/api/auth/callback/education",
  );
  assert.equal(params.has("game"), false);
  assert.equal(params.has("next"), false);
  const cb =
    "auth/callback/education?code=" +
    "c".repeat(43) +
    "&state=" +
    params.get("state");
  assert.equal((await call(cb)).status, 400);
  const id = crypto.randomUUID();
  const before = global.fetch;
  global.fetch = async (url, opt) => {
    const data = JSON.parse(String(opt?.body));
    assert.equal(data.client_id, "chess");
    assert.equal(
      params.get("code_challenge"),
      Buffer.from(
        await crypto.subtle.digest(
          "SHA-256",
          new TextEncoder().encode(data.code_verifier),
        ),
      ).toString("base64url"),
    );
    return Response.json({ id, name: "Tester" });
  };
  const r = await call(cb, { Cookie: cookie(start) });
  global.fetch = before;
  assert.equal(r.status, 303);
  assert.equal(r.headers.get("location"), destination);
  const Cookie = cookie(r);
  const { session } = await (await call("me", { Cookie })).json();
  return { Cookie, "X-Session": session };
}
// Only old public entry pages move. Keep device endpoints and in-flight logins local.
const legacyRequest = (path: string, init?: RequestInit) =>
  worker.fetch(new Request(previousOrigin + path, init), { DB: db });
for (const host of [
  previousOrigin + "/",
  "https://chess-pocket.vercel.app/",
  "https://chess.wotori.io/",
  "https://wotori.github.io/chess-pocket/",
]) {
  assert.equal(
    movedPage(new URL(host + "index.html?game=54&token=untrusted#library")),
    origin + "/?game=54#library",
  );
  assert.equal(movedPage(new URL(host + "?legacy=1")), null);
  assert.equal(
    movedPage(new URL(host + "?game=0&next=//example.org#other")),
    origin + "/",
  );
}
for (const url of [
  origin,
  "https://wotori.github.io/other/",
  "https://example.org/",
  previousOrigin + "/api/me",
]) {
  assert.equal(movedPage(new URL(url)), null);
}
const moved = await legacyRequest("/?game=54&token=untrusted");
assert.equal(moved.status, 307);
assert.equal(moved.headers.get("location"), origin + "/?game=54");
assert.match(moved.headers.get("cache-control")!, /no-store/);
const oldStart = await legacyRequest("/api/login?game=54&next=//example.org");
assert.equal(oldStart.headers.get("location"), origin + "/api/login?game=54");
assert.equal(oldStart.headers.has("set-cookie"), false);
assert.equal(
  (await worker.fetch(new Request("https://example.org/api/login"), { DB: db }))
    .status,
  403,
);
const realFetch = global.fetch;
try {
  const state = "s".repeat(43);
  const oldCallback = "/api/auth/callback/education";
  let callback = "";
  global.fetch = async (_, options) => {
    callback = JSON.parse(String(options?.body)).redirect_uri;
    return Response.json({ id: crypto.randomUUID(), name: "Returning" });
  };
  const oldDone = await legacyRequest(
    oldCallback + "?code=" + "c".repeat(43) + "&state=" + state,
    {
      headers: {
        Cookie: "__Host-flow=" + state + "." + "v".repeat(43) + ".54",
      },
    },
  );
  assert.equal(callback, previousOrigin + oldCallback);
  assert.equal(oldDone.headers.get("location"), "/?legacy=1&game=54");
  assert.equal(
    (await legacyRequest("/api/me", { headers: { Cookie: cookie(oldDone) } }))
      .status,
    200,
  );
} finally {
  global.fetch = realFetch;
}
const ekzaStart = await call(
  "login?game=67330&provider=ekza&next=https://example.com",
);
const via = new URL(ekzaStart.headers.get("location")!);
assert.equal(
  via.origin + via.pathname,
  "https://zhong.ekza.io/education/ekza/start",
);
const returnTo = new URL(via.searchParams.get("next")!, via.origin);
assert.equal(
  returnTo.origin + returnTo.pathname,
  via.origin + "/education/authorize",
);
assert.equal(
  returnTo.searchParams.get("redirect_uri"),
  origin + "/api/auth/callback/education",
);
assert.equal(returnTo.searchParams.get("client_id"), "chess");
assert.equal(returnTo.searchParams.get("code_challenge_method"), "S256");
assert.equal(returnTo.searchParams.has("next"), false);
assert.ok(cookie(ekzaStart).endsWith(".67330"));
const a = await login("?game=79921&next=https://example.org", "/?game=79921"),
  b = await login("?game=%2F%2Fexample.org&next=//example.org", "/");
const start = await call("login?game=4");
const state = new URL(start.headers.get("location")!).searchParams.get("state");
const exchange =
  "auth/callback/education?code=" + "c".repeat(43) + "&state=" + state;
assert.equal(
  (await call(exchange + "wrong", { Cookie: cookie(start) })).status,
  400,
);
const original = global.fetch;
try {
  global.fetch = async () => {
    throw new Error("Offline");
  };
  const failed = await call(exchange, { Cookie: cookie(start) });
  assert.equal(failed.headers.get("location"), "/?login=failed&game=4#profile");
  assert.equal(failed.headers.getSetCookie().length, 1);
  assert.match(failed.headers.get("set-cookie")!, /__Host-flow=;.*Max-Age=0/);
} finally {
  global.fetch = original;
}
const save = {
  game: 1,
  ply: 1,
  total: 2,
  title: "Test",
  moves: "A".repeat(32),
  result: "1-0",
};
assert.equal(
  (await call("study", { ...a, Origin: "https://example.org" }, save)).status,
  403,
);
assert.equal(
  (await call("study", { ...a, Cookie: b.Cookie }, save)).status,
  401,
);
assert.equal((await call("study", a, save)).status, 200);
assert.deepEqual((await (await call("me", b)).json()).progress, []);
const pair = await (await call("pair", a, {})).json();
const { token } = await (await call("device/pair", {}, pair)).json();
assert.equal((await call("device/pair", {}, pair)).status, 401);
const device = { Authorization: "Bearer " + token };
assert.equal((await call("me", device)).status, 401);
assert.equal(
  (await legacyRequest("/api/device/latest", { headers: device })).status,
  200,
);
assert.equal(
  (
    await legacyRequest("/api/study", {
      method: "POST",
      headers: { ...a, Origin: origin, "Content-Type": "application/json" },
      body: JSON.stringify(save),
    })
  ).status,
  403,
);
const last = await (await call("device/latest", device)).json();
assert.equal(last.ply, 1);
assert.equal(
  (await call("device/study", device, { ...last, ply: 3 })).status,
  409,
);
assert.equal(
  (await call("device/study", device, { ...last, ply: 2 })).status,
  200,
);
assert.equal((await call("device/study", device, last)).status, 409);
assert.equal((await (await call("me", a)).json()).progress[0].completed, 1);
const fav = { game: 79921, active: true };
assert.equal((await call("device/favorites", device, fav)).status, 200);
assert.equal((await call("device/favorites", device, fav)).status, 200);
assert.deepEqual((await (await call("me", a)).json()).favorites, [79921]);
assert.deepEqual((await (await call("me", b)).json()).favorites, []);
assert.equal(
  (await call("favorites", a, { ...fav, active: false })).status,
  200,
);
assert.deepEqual(
  (await (await call("device/favorites", device)).json()).favorites,
  [],
);
assert.equal(
  (await call("device/favorites", device, { ...fav, game: 0 })).status,
  400,
);
assert.equal(
  (await call("device/catalog", device, { ...save, game: 2, ply: 2 })).status,
  200,
);
assert.equal(
  (await (await call("device/catalog", device, { ...save, game: 2 })).json())
    .ply,
  2,
);
assert.equal((await (await call("me", a)).json()).progress.length, 2);
await call("revoke", a, {});
assert.equal((await call("device/favorites", device, fav)).status, 401);
assert.equal((await call("device/latest", device)).status, 401);
await call("logout", a, {});
assert.equal((await call("me", a)).status, 401);
console.log(
  "Education callback, account isolation, pairing, replay, conflict, logout and revocation passed",
);
