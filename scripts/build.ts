import { build } from "esbuild";
import {
  readFileSync as read,
  writeFileSync as write,
  mkdirSync,
} from "node:fs";
import { createHash } from "node:crypto";
import manifest from "../data/manifest.json" with { type: "json" };

const archive = read("data/archive.sqlite.gz");
for (const [file, hash] of [
  [archive, manifest.sha256],
  [read("data/ids.tsv"), manifest.registry_sha256],
] as const) {
  if (createHash("sha256").update(file).digest("hex") !== hash)
    throw Error("Catalog checksum mismatch");
}
const js = (
  await build({
    entryPoints: ["src/main.tsx"],
    bundle: true,
    minify: true,
    write: false,
    platform: "browser",
    external: ["node:*", "fs", "path", "crypto"],
  })
).outputFiles[0].text;
const notices = read("NOTICES", "utf8").replaceAll("--", "—");
const head = `<!doctype html><html lang="ru"><!--${notices}--><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Картотека · Chess Pocket</title><style>${read("src/styles/main.css")}</style><div id="root">Загружаем шахматный архив…</div>`;
const html =
  head +
  '<script src="app.js?v=' +
  createHash("sha256").update(js).digest("hex").slice(0, 16) +
  '"></script></html>';
mkdirSync("dist/client", { recursive: true });
write("dist/client/index.html", html);
write("dist/client/app.js", js);
write("dist/client/archive.gz", archive);
if (process.argv.includes("--offline")) {
  const packed = archive.toString("base64");
  write(
    "offline.html",
    head +
      '<script>window.packed="' +
      packed +
      '"</script><script>' +
      js.replace(/<\/script/gi, "<\\/script") +
      "</script></html>",
  );
}
if (process.argv.includes("--worker")) {
  await build({
    entryPoints: ["server/worker.ts"],
    format: "esm",
    platform: "neutral",
    target: "es2022",
    bundle: true,
    outfile: "dist/server/index.js",
    define: { PAGE_HTML: JSON.stringify(html), CLIENT_JS: JSON.stringify(js) },
  });
}
