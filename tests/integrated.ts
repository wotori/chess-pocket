import { chromium } from "playwright-core";
import { writeFileSync } from "node:fs";
import assert from "node:assert/strict";
import { api } from "../server/api.ts";
import { origin } from "../shared/protocol.ts";
import { call, db } from "./fixture.ts";
const local = "http://127.0.0.1:19862";
const actual = global.fetch;
global.fetch = (url, options) =>
  actual(String(url).replace("https://zhong.wotori.io", local), options);
const login = await call("login");
const target = new URL(login.headers.get("location")!);
const password = crypto.randomUUID(),
  loginName = "chess_" + crypto.randomUUID();
const create = await actual(local + "/register", {
  method: "POST",
  redirect: "manual",
  body: new URLSearchParams({
    login: loginName,
    password,
    password_confirm: password,
  }),
});
assert.equal(create.status, 303);
const grant = await actual(local + target.pathname + target.search, {
  headers: { cookie: create.headers.get("set-cookie")!.split(";")[0] },
  redirect: "manual",
});
assert.equal(grant.status, 303);
const done = await api(
  new Request(grant.headers.get("location")!, {
    headers: { cookie: login.headers.get("set-cookie")!.split(";")[0] },
  }),
  db,
);
assert.equal(done.status, 303);
const Cookie = done.headers.getSetCookie().at(-1)!.split(";")[0];
const browser = await chromium.launch({ executablePath: process.env.CHROME });
try {
  const p = await browser.newPage();
  p.setDefaultTimeout(15000);
  p.on("pageerror", console.error);
  let disconnected = false;
  await p.route("**/*", async (r) => {
    const req = r.request(),
      path = new URL(req.url()).pathname;
    if (path.startsWith("/api/")) {
      if (disconnected && path === "/api/favorites") return r.abort();
      const res = await call(
        path.slice(5),
        { Cookie, "X-Session": req.headers()["x-session"] || "" },
        req.postData() ? JSON.parse(req.postData()!) : undefined,
      );
      return r.fulfill({
        status: res.status,
        contentType: "application/json",
        body: await res.text(),
      });
    }
    return r.fulfill({
      path: "dist/client" + (path === "/" ? "/index.html" : path),
    });
  });
  await p.goto(origin);
  await p.getByText(loginName).waitFor();
  await p.getByRole("button", { name: "Далее", exact: true }).click();
  await p.getByText("Сохранено", { exact: true }).waitFor();
  await p.locator("summary").click();
  await p.getByText("Код для Cardputer").click();
  const code = await p.locator("details p b").innerText();
  const { token } = await (await call("device/pair", {}, { code })).json();
  const device = { Authorization: "Bearer " + token };
  const game = await (await call("device/latest", device)).json();
  assert.equal(game.ply, 1);
  disconnected = true;
  await p.getByRole("button", { name: "В избранное", exact: true }).click();
  await p.waitForFunction(() =>
    Object.keys(localStorage).some(
      (k) => k.endsWith(":pending") && localStorage.getItem(k) !== "{}",
    ),
  );
  await p
    .getByText("Нет связи. Повторим синхронизацию автоматически.")
    .waitFor();
  disconnected = false;
  await p.evaluate(() => window.dispatchEvent(new Event("online")));
  await p.waitForFunction(() =>
    Object.keys(localStorage).some(
      (k) => k.endsWith(":pending") && localStorage.getItem(k) === "{}",
    ),
  );
  assert.deepEqual(
    (await (await call("device/favorites", device)).json()).favorites,
    [game.game],
  );
  await call("device/favorites", device, { game: game.game, active: false });
  assert.equal(Buffer.from(game.moves, "base64").length, game.total * 12);
  if (process.env.GAME_BIN)
    writeFileSync(process.env.GAME_BIN, Buffer.from(game.moves, "base64"));
  const res = await call("device/study", device, {
    game: game.game,
    ply: 3,
    updated: game.updated,
  });
  assert.equal(res.status, 200);
  await p.reload();
  await p.getByText(loginName).waitFor();
  await p.getByRole("button", { name: "Избранное (0)", exact: true }).waitFor();
  assert.match(await p.locator(".move").innerText(), /3 \/ /);
  console.log(
    "PASS FastAPI PKCE → React → SQLite → device → React",
    game.total,
  );
} finally {
  await browser.close();
}
