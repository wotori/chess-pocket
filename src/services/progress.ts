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
      const saved = await api<Revision>("study", user.session, {
        ...item,
        updated: user.byGame.get(game)?.updated,
      });
      user.byGame.set(game, { ...saved, game, ply, total });
      notify("Сохранено");
    })
    .catch((e) => notify(e.message));
}
