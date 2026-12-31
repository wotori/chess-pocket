import { type Me } from "../../shared/protocol";
import { origin, previousOrigin, catalogueId } from "../../shared/domains";
import type { User } from "../types";
// Only the two hosts bound to the same Worker may request account data.
const online =
  !window.packed && [origin, previousOrigin].includes(location.origin);
export function loginUrl(game?: number) {
  if (window.packed || location.protocol === "file:") return null;
  const url = new URL("/api/login", origin);
  if (game) url.searchParams.set("game", String(game));
  return url.href;
}
export function initialGame() {
  if (!online) return null;
  const query = new URLSearchParams(location.search);
  return Number(catalogueId(query.get("game"))) || null;
}
export async function api<T>(
  path: string,
  session?: string,
  data: unknown = {},
): Promise<T> {
  const response = await fetch(
    "/api/" + path,
    session
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-Session": session },
          body: JSON.stringify(data),
          keepalive: true,
        }
      : { cache: "no-store" },
  );
  if (!response.ok)
    throw new Error(
      response.status === 409
        ? "Позиция уже изменена. Обновите страницу."
        : response.status === 401
          ? "Войдите заново"
          : "Нет связи с сервером",
    );
  return response.json();
}
export async function account(): Promise<User | null> {
  if (!online) return null;
  try {
    const profile = await api<Me>("me");
    const byGame = new Map(profile.progress.map((p) => [p.game, p]));
    return { ...profile, byGame, queue: Promise.resolve() };
  } catch {
    return null;
  }
}
