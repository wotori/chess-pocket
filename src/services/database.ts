import init from "sql.js/dist/sql-asm-memory-growth.js";
import type { Database } from "sql.js";
import type { GameRow } from "../types";
import manifest from "../../data/manifest.json";

export async function loadCatalog() {
  const SQL = await init();
  const resp = window.packed
    ? new Response(Uint8Array.from(atob(window.packed), (s) => s.charCodeAt(0)))
    : await fetch("./archive.gz?v=" + manifest.sha256);
  if (!resp.ok || !resp.body) throw new Error("Catalog unavailable");
  const bytes = await new Response(
    resp.body.pipeThrough(new DecompressionStream("gzip")),
  ).arrayBuffer();
  const db = new SQL.Database(new Uint8Array(bytes));
  const result = db.exec(
    "SELECT game_id,day,w,b,result,event,round FROM games ORDER BY day DESC",
  )[0];
  if (result.values.length !== manifest.games)
    throw new Error("Catalog version mismatch");
  const rows: GameRow[] = result.values.map(([id, day, w, b, r, e, n]) => ({
    id: Number(id),
    day: String(day),
    white: String(w),
    black: String(b),
    result: String(r),
    event: String(e),
    round: String(n),
    search: [w, b, e].join(" ").toLowerCase(),
  }));
  return { db, rows, blob: URL.createObjectURL(new Blob([bytes])) };
}
export function loadMoves(db: Database, id: number) {
  const result = db.exec("SELECT moves FROM games WHERE game_id=?", [id]);
  return String(result[0].values[0][0]).split(" ");
}
