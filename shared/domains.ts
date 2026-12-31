import manifest from "../data/manifest.json" with { type: "json" };

export const origin = "https://chess.ekza.io";
export const issuer = "https://zhong.ekza.io";
export const previousOrigin =
  "https://chess-archive-wotori.spry-acorn-7841.chatgpt.site";

export function catalogueId(value: string | null) {
  return value &&
    /^[1-9]\d{0,8}$/.test(value) &&
    Number(value) <= manifest.last_id
    ? value
    : "";
}

// Redirect only the published entry pages. Never forward a token or arbitrary URL.
// ?legacy=1 lets returning guests access favorites stored under the old origin.
export function movedPage(url: URL) {
  const { origin: host, pathname, searchParams, hash } = url;
  if (searchParams.get("legacy") === "1") return null;
  const root =
    host === "https://wotori.github.io"
      ? "/chess-pocket/"
      : [
            previousOrigin,
            "https://chess-pocket.vercel.app",
            "https://chess.wotori.io",
          ].includes(host)
        ? "/"
        : null;
  if (!root || (pathname !== root && pathname !== root + "index.html"))
    return null;
  const target = new URL(origin);
  const game = catalogueId(searchParams.get("game"));
  if (game) target.searchParams.set("game", game);
  if (["#library", "#game", "#profile"].includes(hash)) target.hash = hash;
  return target.href;
}
