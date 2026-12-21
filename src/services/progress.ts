import { api } from "./auth";
import type { Revision, Study } from "../../shared/protocol";
import type { GameRow, User, Position, Notify } from "../types";
function square(s: string) {
  return s.charCodeAt(0) - 97 + 8 * (Number(s[1]) - 1);
}
export function pack(positions: Position[]) {
  let bytes = "";
  for (const { move: m } of positions.slice(1)) {
    if (!m) throw new Error("Missing move");
    const promo = m.promotion
      ? m.color === "w"
        ? m.promotion.toUpperCase()
        : m.promotion
      : "\0";
    bytes +=
      m.san.padEnd(9, "\0") +
      String.fromCharCode(square(m.from), square(m.to)) +
      promo;
  }
  return btoa(bytes);
}
export function record(
  user: User,
  row: GameRow,
  positions: Position[],
  ply: number,
  notify: Notify,
) {
  const { id: game, day: d, white: w, black: b, result } = row;
  const title = (d.slice(0, 4) + " " + w + " - " + b)
    .normalize("NFKD")
    .replace(/[^ -~]/g, "")
    .slice(0, 39);
  const total = positions.length - 1;
  const item: Study = {
    game,
    ply,
    total,
    title,
    result,
    moves: pack(positions),
  };
  notify("Сохранение…");
  user.queue = user.queue
    .then(async () => {
      const key = "chess-pocket:study:" + user.owner + ":" + game;
      item.updated = user.byGame.get(game)?.updated;
      try {
        localStorage.setItem(key, JSON.stringify(item));
      } catch {}
      const saved = await api<Revision>("study", user.session, item);
      try {
        if (localStorage.getItem(key) === JSON.stringify(item))
          localStorage.removeItem(key);
      } catch {}
      user.byGame.set(game, { ...saved, game, ply, total });
      notify("Сохранено");
    })
    .catch((e) => notify(e.message));
}

// Keep interrupted saves under the immutable profile ID, never the display name.
export function retryPositions(user: User, notify: Notify) {
  const prefix = "chess-pocket:study:" + user.owner + ":";
  user.queue = user.queue
    .then(async () => {
      for (const key of Object.keys(localStorage).filter((k) =>
        k.startsWith(prefix),
      )) {
        const value = localStorage.getItem(key);
        if (!value) continue;
        try {
          const item: Study = JSON.parse(value);
          const saved = await api<Revision>("study", user.session, item);
          const { game, ply, total } = item;
          user.byGame.set(game, { ...saved, game, ply, total });
          if (localStorage.getItem(key) === value) localStorage.removeItem(key);
          notify("Сохранено");
        } catch (e) {
          notify(e instanceof Error ? e.message : "Ошибка синхронизации");
        }
      }
    })
    .catch(() => notify("Нет доступа к локальному хранилищу"));
}
