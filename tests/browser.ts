import { origin } from "../shared/domains.ts";
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({ executablePath: process.env.CHROME });
try {
  const p = await browser.newPage();
  p.on("console", (m) => console.log(m.text().slice(0, 200)));
  p.on("pageerror", console.error);
  await p.goto(
    process.argv[2] || new URL("../offline.html", import.meta.url).href,
  );
  await p.waitForSelector(".row", { timeout: 20000 });
  const login = p.getByRole("link", { name: "Войти через Zhong", exact: true });
  const ekza = p.getByRole("link", { name: "Войти через Ekza", exact: true });
  if (new URL(p.url()).protocol === "file:") {
    assert.equal(await login.count(), 0);
    assert.equal(await ekza.count(), 0);
    assert.equal(await p.locator(".profile-link").count(), 0);
  } else {
    const link = await login.getAttribute("href");
    assert.ok(link);
    assert.equal(await ekza.getAttribute("href"), link + "&provider=ekza");
    const target = new URL(link);
    assert.equal(target.origin + target.pathname, origin + "/api/login");
    assert.match(target.search, /^\?game=\d+$/);
    assert.equal(await p.locator(".profile-link").getAttribute("href"), link);
  }
  const player = p.locator("aside");
  const button = (name: string) =>
    player.getByRole("button", { name, exact: true });
  const pieces = p.locator(".board svg[data-piece]");
  assert.equal(await p.locator(".square").count(), 64);
  assert.equal(await pieces.count(), 32);
  for (const [rank, color] of [
    ["2", "w"],
    ["7", "b"],
  ]) {
    assert.equal(
      await p
        .locator(`.square[data-square$="${rank}"] .${color}[data-piece=p]`)
        .count(),
      8,
    );
  }
  const pawns = await p.locator(".board [data-piece=p]").evaluateAll((nodes) =>
    nodes.map((el) => {
      const shape = el.querySelector("path")!;
      return {
        fill: getComputedStyle(shape).fill,
        height:
          shape.getBoundingClientRect().height /
          el.parentElement!.getBoundingClientRect().height,
      };
    }),
  );
  assert.notEqual(pawns[0].fill, pawns[8].fill);
  assert.ok(pawns.every((p) => p.height > 0.45 && p.height < 0.65));
  const top = p.locator(".opponent b").first();
  const white = await p.locator(".opponent b").last().innerText();
  await button("Перевернуть доску").click();
  assert.equal(
    await p.locator(".square").first().getAttribute("data-square"),
    "h1",
  );
  assert.equal(await top.innerText(), white);
  await button("Перевернуть доску").click();
  assert.equal(
    await p.locator(".square").first().getAttribute("data-square"),
    "a8",
  );
  await button("В избранное").click();
  await p.reload();
  await p.getByRole("button", { name: "Избранное (1)", exact: true }).click();
  assert.equal(await p.locator(".row").count(), 1);
  await button("В избранном").click();
  await p.getByText("Здесь появятся", { exact: false }).waitFor();
  await p.getByText("Сбросить", { exact: true }).click();
  await p.getByText("Шахматисты", { exact: true }).click();
  await p.getByLabel("Фамилия шахматиста").fill("Каспаров");
  await p.locator(".names button").first().click();
  await p.getByPlaceholder("Соперник").fill("Карпов");
  await p.getByLabel("Год от").fill("1985");
  await p.getByLabel("Год до").fill("1985");
  assert.match(await p.locator(".meta").innerText(), /^24 /);
  await p.getByText("Сбросить", { exact: true }).click();
  console.log(await p.locator(".meta").innerText());
  await p.getByText("Фишер", { exact: true }).click();
  await p.getByLabel("Год от").fill("1972");
  await p.getByLabel("Год до").fill("1972");
  console.log(await p.locator(".row").first().innerText());
  await p.locator(".meta button").click();
  await button("Далее").click();
  assert.match(await p.locator(".move").innerText(), /1 \/ /);
  assert.equal(await p.locator(".square.hit").count(), 2);
  assert.equal(await p.locator(".turn").innerText(), "Ход чёрных");
  await button("Вслепую").click();
  assert.equal(await pieces.count(), 0);
  await button("К доске").click();
  assert.equal(await pieces.count(), 32);
  await button("В конец").click();
  assert.ok(await button("Далее").isDisabled());
  await button("В начало").click();
  assert.ok(await button("Назад").isDisabled());
  await p.setViewportSize({ width: 375, height: 790 });
  await p.locator(".row").nth(1).click();
  assert.equal(await p.evaluate(() => document.body.scrollWidth), 375);
  await p.emulateMedia({ reducedMotion: "reduce" });
  await p.getByRole("link", { name: "Картотека", exact: true }).click();
  const search = p.getByLabel("Поиск", { exact: true });
  await search.fill("zzzzz-нет-совпадений");
  assert.equal(await p.locator(".row").count(), 0);
  await search.fill("Фишер");
  await p.locator(".row").first().waitFor();
  const rect = await search.boundingBox();
  assert.ok(rect && rect.y >= 0 && rect.y + rect.height <= 790);
} finally {
  await browser.close();
}
