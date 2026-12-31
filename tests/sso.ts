import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { chromium } from "playwright-core";
import { api } from "../server/api.ts";
import { type Me } from "../shared/protocol.ts";
import { origin } from "../shared/domains.ts";
import { db } from "./fixture.ts";

const local = "http://127.0.0.1:19862";
const issuer = "https://zhong.ekza.io";
const mirrors = [
  "https://chess-pocket.vercel.app/",
  "https://wotori.github.io/chess-pocket/",
];
const files = new Map([
  ["", "text/html;charset=utf-8"],
  ["app.js", "application/javascript"],
  ["archive.gz", "application/octet-stream"],
]);

// Keep both server-side token exchange and browser traffic on loopback.
const actual = globalThis.fetch;
let exchanges = 0;
let mirrorDownloads = 0;
function zhong(request: Request) {
  const url = new URL(request.url);
  assert.ok(url.origin === issuer || url.origin === local);
  if (url.pathname === "/api/education/token") exchanges++;
  return actual(new Request(local + url.pathname + url.search, request), {
    redirect: "manual",
  });
}
globalThis.fetch = (input, init) => zhong(new Request(input, init));
function serve(request: Request) {
  const url = new URL(request.url);
  if (url.origin === issuer || url.origin === local) return zhong(request);
  if (url.origin === origin && url.pathname.startsWith("/api/"))
    return api(request, db);
  if (url.pathname === "/favicon.ico")
    return new Response(null, { status: 204 });
  const path = url.origin + url.pathname;
  const base = [...mirrors, origin + "/"].find((site) => path.startsWith(site));
  assert.ok(base, "Unexpected browser origin: " + url.origin);
  const file = path.slice(base.length);
  if (base !== origin + "/" && file === "archive.gz") mirrorDownloads++;
  const type = files.get(file);
  assert.ok(type, "Unexpected asset: " + file);
  return new Response(readFileSync("dist/client/" + (file || "index.html")), {
    headers: { "Content-Type": type },
  });
}

const browser = await chromium.launch({
  executablePath: process.env.CHROME,
  args: ["--host-resolver-rules=MAP * ~NOTFOUND", "--no-proxy-server"],
});
try {
  const context = await browser.newContext({ serviceWorkers: "block" });
  const page = await context.newPage();
  page.setDefaultTimeout(20000);
  // CDP intercepts every hop of a 303 chain. Chromium handles the real
  // Set-Cookie headers, including distinct flow and session cookies.
  const cdp = await context.newCDPSession(page);
  await cdp.send("Fetch.enable");
  cdp.on("Fetch.requestPaused", async ({ requestId, request }) => {
    const response = await serve(
      new Request(request.url, {
        method: request.method,
        headers: request.headers,
        body: request.postData,
      }),
    );
    await cdp.send("Fetch.fulfillRequest", {
      requestId,
      responseCode: response.status,
      responseHeaders: Array.from(response.headers, ([name, value]) => ({
        name,
        value,
      })),
      body: Buffer.from(await response.arrayBuffer()).toString("base64"),
    });
  });

  const name = "chess_" + crypto.randomUUID();
  const login = page.getByRole("link", {
    name: "Войти через Zhong",
    exact: true,
  });
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const ply = page.getByLabel("Полуход", { exact: true });
  const game = page.locator(".row.chosen");
  let owner: string | undefined;
  for (const [index, mirror] of mirrors.entries()) {
    await page.goto(mirror);
    await page.waitForURL(origin + "/");
    assert.equal(new URL(page.url()).origin, origin);
    await page.locator(".row").nth(1).click();
    const selected = await game.innerText();
    assert.equal(await ply.inputValue(), "0");
    const nav = page.getByRole("link", { name: "Войти", exact: true });
    const href = await login.getAttribute("href");
    assert.equal(await nav.getAttribute("href"), href);
    const gameId = Number(new URL(href!).searchParams.get("game"));
    await login.click();
    if (index === 0) {
      // Registration follows Zhong's real login redirect and preserves next.
      await page.locator('a[href^="/register"]').click();
      const password = crypto.randomUUID();
      await page.locator('[name="login"]').fill(name);
      await page.locator('[name="password"]').fill(password);
      await page.locator('[name="password_confirm"]').fill(password);
      await page
        .locator('form[action="/register"] button[type=submit]')
        .click();
    }

    await page.locator(".account").getByText(name, { exact: true }).waitFor();
    assert.equal(new URL(page.url()).origin, origin);
    assert.equal(exchanges, index + 1);
    assert.equal(await game.innerText(), selected);
    assert.equal(await ply.inputValue(), String(index));
    if (index === 0) {
      const [saved] = await Promise.all([
        page.waitForResponse(
          (r) =>
            r.url() === origin + "/api/favorites" &&
            r.request().method() === "POST",
        ),
        button("В избранное").click(),
      ]);
      assert.equal(saved.status(), 200);
    }
    await button("В избранном").waitFor();
    await button("Далее").click();
    await page.getByText("Сохранено", { exact: true }).waitFor();
    const me: Me = await page.evaluate(async () =>
      (await fetch("/api/me")).json(),
    );
    owner ??= me.owner;
    assert.equal(me.owner, owner);
    assert.equal(me.progress.length, 1);
    assert.equal(me.progress[0].ply, index + 1);
    assert.equal(me.progress[0].game, gameId);
    assert.deepEqual(me.favorites, [gameId]);

    await button("Выйти").click();
    await login.waitFor();
    assert.equal(new URL(page.url()).origin, origin);
    assert.equal(
      await page.evaluate(async () => (await fetch("/api/me")).status),
      401,
    );
  }
  assert.equal(mirrorDownloads, 0);
  await page.goto(mirrors[1] + "?game=67330&secret=scrubbed#library");
  await page.waitForURL(origin + "/?game=67330#library");
  await page.locator(".row.chosen").waitFor();
  assert.equal(
    await login.getAttribute("href"),
    origin + "/api/login?game=67330",
  );
  await page.goto(mirrors[0] + "?legacy=1");
  await page.locator(".row").first().waitFor();
  assert.equal(page.url(), mirrors[0] + "?legacy=1");
  assert.equal(mirrorDownloads, 1);
  console.log(
    "PASS Vercel + GitHub Pages → Zhong → shared Chess Pocket profile",
  );
} finally {
  globalThis.fetch = actual;
  await browser.close();
}
