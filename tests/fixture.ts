import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import type { Database } from "../server/context.ts";
import { api } from "../server/api.ts";
const sql = new DatabaseSync(":memory:");
sql.exec(readFileSync("drizzle/0000_chess.sql", "utf8"));
sql.exec(readFileSync("drizzle/0001_favorites.sql", "utf8"));
export const db: Database = {
  prepare(q: string) {
    return {
      bind(...args: (string | number)[]) {
        const s = sql.prepare(q);
        return {
          first: async <T>() => (s.get(...args) as T | undefined) ?? null,
          all: async <T>() => ({ results: s.all(...args) as T[] }),
          run: async () => s.run(...args),
        };
      },
    };
  },
  batch(cmds) {
    return Promise.all(cmds.map((c) => c.run()));
  },
};
import { origin } from "../shared/protocol.ts";
export const call = (
  path: string,
  h: Record<string, string> = {},
  data?: unknown,
) =>
  api(
    new Request(
      origin + "/api/" + path,
      data
        ? {
            headers: {
              "Content-Type": "application/json",
              Origin: origin,
              ...h,
            },
            method: "POST",
            body: JSON.stringify(data),
          }
        : { headers: h },
    ),
    db,
  );
