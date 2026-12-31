import { origin, type Me } from "../../shared/protocol";
import type { User } from "../types";
// Both static sites navigate to the same first-party session. They never
// request credentials or read the signed-in user's data across origins.
const online = !window.packed && location.origin === origin;
export function loginUrl(game?: number) {
  if (window.packed || location.protocol === "file:") return null;
  const url = new URL("/api/login", origin);
  if (game) url.searchParams.set("game", String(game));
  return url.href;
}
export function initialGame() {
  if (!online) return null;
  const query = new URLSearchParams(location.search);
  const id = Number(query.get("game"));
  return Number.isSafeInteger(id) && id > 0 ? id : null;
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
