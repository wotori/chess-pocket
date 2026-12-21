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
  await p.getByText("☆ В избранное").click();
  await p.reload();
  await p.getByText("★ Избранное (1)").click();
  assert.equal(await p.locator(".row").count(), 1);
  await p.getByText("★ В избранном").click();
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
  await p.getByText("Далее", { exact: true }).click();
  assert.match(await p.locator(".move").innerText(), /1 \/ /);
  await p.getByText("Вслепую", { exact: true }).click();
  assert.equal(await p.locator(".board span").count(), 0);
  await p.setViewportSize({ width: 375, height: 790 });
  await p.locator(".row").nth(1).click();
  assert.equal(await p.evaluate(() => document.body.scrollWidth), 375);
} finally {
  await browser.close();
}
