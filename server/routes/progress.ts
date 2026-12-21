import { type Context, type Person, fail, json } from "../context.ts";
import type { Progress, Me, Revision } from "../../shared/protocol.ts";
import manifest from "../../data/manifest.json" with { type: "json" };
const integer = (v: unknown): v is number => Number.isSafeInteger(v);
export async function progress(
  ctx: Context,
  { owner, name }: Person,
  hash: string,
  device: boolean,
) {
  const { get, path, body, sql, now } = ctx;
  const favorites = async () =>
    (
      await sql(
        "SELECT game FROM favorite WHERE owner=? ORDER BY game",
        owner,
      ).all<{ game: number }>()
    ).results.map((r) => r.game);
  if (path === (device ? "/api/device/favorites" : "/api/favorites")) {
    if (get) return json({ owner, favorites: await favorites() });
    const { game, active } = await body(128);
    if (
      !integer(game) ||
      game < 1 ||
      game > manifest.last_id ||
      typeof active !== "boolean"
    )
      return fail();
    if (active) {
      const added = await sql(
        "INSERT OR IGNORE INTO favorite SELECT ?,? WHERE (SELECT count(*) FROM favorite WHERE owner=?)<256 RETURNING game",
        owner,
        game,
        owner,
      ).first();
      if (
        !added &&
        !(await sql(
          "SELECT 1 FROM favorite WHERE owner=? AND game=?",
          owner,
          game,
        ).first())
      )
        return fail(422);
    } else
      await sql(
        "DELETE FROM favorite WHERE owner=? AND game=?",
        owner,
        game,
      ).run();
    return json({ game, active });
  }
  if (get && path === "/api/me") {
    const { results } = await sql(
      "SELECT game,ply,total,completed,updated FROM study WHERE owner=? ORDER BY updated DESC LIMIT 1000",
      owner,
    ).all<Progress>();
    return json({
      name,
      owner,
      favorites: await favorites(),
      session: hash.slice(0, 20),
      progress: results,
    } satisfies Me);
  }
  if (
    !get &&
    (path === "/api/study" ||
      path === "/api/device/study" ||
      path === "/api/device/catalog")
  ) {
    const { game, ply, total, title, result, moves, updated } =
      await body(10000);
    if (
      !integer(game) ||
      game < 1 ||
      game > manifest.last_id ||
      !integer(ply) ||
      ply < 0 ||
      ply > 512
    )
      return fail();
    if (device && path !== "/api/device/catalog") {
      if (!integer(updated)) return fail();
      const row = await sql(
        "UPDATE study SET ply=?,completed=max(completed,?=total),updated=max(updated+1,?) WHERE owner=? AND game=? AND updated=? AND ?<=total RETURNING updated",
        ply,
        ply,
        now,
        owner,
        game,
        updated,
        ply,
      ).first<{ updated: number }>();
      return row ? json(row) : fail(409);
    }
    if (
      !integer(total) ||
      total < 1 ||
      total > 512 ||
      ply > total ||
      typeof title !== "string" ||
      !/^[ -~]{1,39}$/.test(title) ||
      typeof result !== "string" ||
      !["1-0", "0-1", "1/2-1/2", "*"].includes(result) ||
      typeof moves !== "string" ||
      moves.length !== total * 16 ||
      !/^[a-zA-Z0-9+/]+$/.test(moves)
    )
      return fail();
    if (device) {
      // Offline replays must never rewind a newer position from the browser.
      await sql(
        `INSERT INTO study VALUES(?,?,?,?,?,?,?,?,?)
        ON CONFLICT(owner,game) DO UPDATE SET ply=excluded.ply,
        completed=max(study.completed,excluded.completed),updated=max(study.updated+1,excluded.updated)
        WHERE study.total=excluded.total AND study.ply<excluded.ply`,
        owner,
        game,
        ply,
        total,
        +(ply === total),
        now,
        title,
        result,
        moves,
      ).run();
      const saved = await sql(
        "SELECT ply,updated,completed FROM study WHERE owner=? AND game=? AND total=?",
        owner,
        game,
        total,
      ).first();
      return saved ? json(saved) : fail(409);
    }
    const row = await sql(
      `INSERT INTO study VALUES(?,?,?,?,?,?,?,?,?)
     ON CONFLICT(owner,game) DO UPDATE SET ply=excluded.ply,completed=max(study.completed,excluded.completed),updated=max(study.updated+1,excluded.updated)
     WHERE study.updated=? RETURNING updated,completed`,
      owner,
      game,
      ply,
      total,
      +(ply === total),
      now,
      title,
      result,
      moves,
      integer(updated) ? updated : 0,
    ).first<Revision>();
    return row ? json(row) : fail(409);
  }
  return fail(404);
}
