export interface Person {
  owner: string;
  name: string;
}
interface BoundStatement {
  first<T>(): Promise<T | null>;
  all<T>(): Promise<{ results: T[] }>;
  run(): Promise<unknown>;
}
export interface Database {
  prepare(query: string): {
    bind(...values: (number | string)[]): BoundStatement;
  };
  batch(queries: BoundStatement[]): Promise<unknown>;
}
const base64 = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");
export const random = () => base64(crypto.getRandomValues(new Uint8Array(32)));
export const digest = async (s: string) =>
  base64(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)),
    ),
  );
export const privateHeaders = {
  "Cache-Control": "private, no-store",
  "Referrer-Policy": "no-referrer",
};
export const json = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: privateHeaders });
export const fail = (status = 400) => json({ error: status }, status);
export const validKey = (s: unknown): s is string =>
  typeof s === "string" && /^[\w-]{43}$/.test(s);
export function context(request: Request, db: Database) {
  const url = new URL(request.url),
    path = url.pathname,
    now = Date.now(),
    get = request.method === "GET";
  const read = (key: string) =>
    request.headers
      .get("Cookie")
      ?.split(/; */)
      .find((c) => c.startsWith("__Host-" + key + "="))
      ?.split("=")[1] || "";
  const sql = (q: string, ...args: (string | number)[]) =>
    db.prepare(q).bind(...args);
  const saveAccess = async (
    key: string,
    person: Person,
    kind: "web" | "code" | "device",
    ttl: number,
  ) =>
    sql(
      "INSERT INTO access VALUES(?,?,?,?,?)",
      await digest(key),
      person.owner,
      person.name,
      kind,
      now + ttl * 1000,
    );
  async function body(limit: number): Promise<Record<string, unknown>> {
    if (!request.body || Number(request.headers.get("Content-Length")) > limit)
      return {};
    let size = 0,
      data = "";
    const decoder = new TextDecoder();
    for await (const part of request.body) {
      size += part.length;
      if (size > limit) return {};
      data += decoder.decode(part, { stream: true });
    }
    try {
      const value: unknown = JSON.parse(data + decoder.decode());
      return typeof value === "object" && value !== null
        ? (value as Record<string, unknown>)
        : {};
    } catch {
      return {};
    }
  }
  return { request, db, sql, read, saveAccess, body, url, path, now, get };
}
export type Context = ReturnType<typeof context>;
