import { api } from "./api";
import type { Database } from "./context";
import manifest from "../data/manifest.json";
declare const PAGE_HTML: string, CLIENT_JS: string;
interface Environment {
  DB: Database;
  ASSETS?: { fetch(request: Request): Promise<Response> };
}
export default {
  async fetch(
    request: Request,
    env: Environment,
    ctx?: { waitUntil(task: Promise<void>): void },
  ) {
    const path = new URL(request.url).pathname;
    if (path.startsWith("/api/"))
      return api(
        request,
        env.DB,
        ctx ? (task) => ctx.waitUntil(task) : undefined,
      );
    if (path === "/" || path === "/index.html")
      return new Response(PAGE_HTML, {
        headers: { "Content-Type": "text/html;charset=UTF-8" },
      });
    if (path === "/app.js")
      return new Response(CLIENT_JS, {
        headers: { "Content-Type": "application/javascript" },
      });
    if (path !== "/archive.gz")
      return new Response("Not found", { status: 404 });
    if (env.ASSETS) {
      const response = await env.ASSETS.fetch(request);
      if (response.ok) return response;
    }
    const raw = await fetch(
      "https://raw.githubusercontent.com/wotori/chess-pocket/main/data/archive.sqlite.gz",
    );
    if (!raw.ok) return new Response("Missing catalog", { status: 503 });
    const data = await raw.arrayBuffer();
    const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", data));
    if (
      Array.from(hash, (b) => b.toString(16).padStart(2, "0")).join("") !==
      manifest.sha256
    )
      return new Response("Catalog mismatch", { status: 503 });
    return new Response(data, {
      headers: { "Content-Type": "application/octet-stream" },
    });
  },
};
