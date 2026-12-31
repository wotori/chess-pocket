import {
  issuer,
  previousOrigin,
  origin,
  catalogueId,
} from "../../shared/domains.ts";
import {
  type Context,
  type Person,
  digest,
  random,
  validKey,
  privateHeaders,
  fail,
} from "../context.ts";
const client_id = "chess";
const cookie = (key: string, value: string, age: number) =>
  "__Host-" +
  key +
  "=" +
  value +
  "; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=" +
  age;
function redirect(location: string, ...cookies: string[]) {
  const headers = new Headers({ ...privateHeaders, location });
  for (const value of cookies) headers.append("Set-Cookie", value);
  return new Response(null, { status: 303, headers });
}

export async function authorize(ctx: Context) {
  const { get, path, read, url, now, db, sql, saveAccess } = ctx;
  // api() has already matched one of our two exact origins.
  const legacy = url.origin === previousOrigin;
  const redirect_uri = url.origin + "/api/auth/callback/education";
  if (get && path === "/api/login") {
    const game = catalogueId(url.searchParams.get("game"));
    if (legacy)
      return redirect(origin + "/api/login" + (game ? "?game=" + game : ""));
    const verifier = random(),
      state = random();
    const query = new URLSearchParams({
      client_id,
      redirect_uri,
      state,
      code_challenge: await digest(verifier),
      code_challenge_method: "S256",
    });
    const authorizePath = "/education/authorize?" + query;
    const destination =
      url.searchParams.get("provider") === "ekza"
        ? "/education/ekza/start?" +
          new URLSearchParams({ next: authorizePath })
        : authorizePath;
    return redirect(
      issuer + destination,
      cookie("flow", [state, verifier, game].join("."), 600),
    );
  }
  if (get && url.origin + path === redirect_uri) {
    const [state, code_verifier, selected] = read("flow").split("."),
      game = catalogueId(selected),
      code = url.searchParams.get("code");
    if (
      !validKey(state) ||
      !validKey(code_verifier) ||
      !validKey(code) ||
      state !== url.searchParams.get("state")
    )
      return fail();
    const rejected = () =>
      redirect(
        "/?login=failed" +
          (legacy ? "&legacy=1" : "") +
          (game ? "&game=" + game : "") +
          "#profile",
        cookie("flow", "", 0),
      );
    const response = await fetch(issuer + "/api/education/token", {
      method: "POST",
      redirect: "error",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ client_id, redirect_uri, code, code_verifier }),
      signal: AbortSignal.timeout(12000),
    }).catch(() => null);
    if (!response?.ok) return rejected();
    const { id, name, chess_sync } =
      (await response.json().catch(() => null)) ?? {};
    if (
      typeof id !== "string" ||
      !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(id) ||
      typeof name !== "string" ||
      name.length > 200
    )
      return rejected();
    const key = random(),
      age = 604800;
    await db.batch([
      sql(
        "DELETE FROM access WHERE expires<=? OR digest=?",
        now,
        await digest(read("session")),
      ),
      ...(validKey(chess_sync)
        ? [
            sql(
              `INSERT INTO education_export(owner,capability,revision) VALUES(?,?,?)
        ON CONFLICT(owner) DO UPDATE SET capability=excluded.capability,revision=max(education_export.revision+1,excluded.revision),sent=0`,
              id,
              chess_sync,
              now,
            ),
          ]
        : []),
      await saveAccess(key, { owner: id, name }, "web", age),
    ]);
    return redirect(
      legacy
        ? "/?legacy=1" + (game ? "&game=" + game : "")
        : game
          ? "/?game=" + game
          : "/",
      cookie("flow", "", 0),
      cookie("session", key, age),
    );
  }
}

export async function authenticate(ctx: Context, device: boolean) {
  const { request, read, sql, now, get } = ctx;
  const key = device
    ? request.headers.get("Authorization")?.match(/^Bearer ([\w-]{43})$/)?.[1]
    : read("session");
  if (!validKey(key)) return fail(401);
  const hash = await digest(key);
  const user = await sql(
    "SELECT owner,name FROM access WHERE digest=? AND kind=? AND expires>?",
    hash,
    device ? "device" : "web",
    now,
  ).first<Person>();
  if (!user) return fail(401);
  const { path } = ctx;
  if (!get && !device && request.headers.get("X-Session") !== hash.slice(0, 20))
    return fail(401);
  if (!get && path === "/api/logout") {
    await sql("DELETE FROM access WHERE digest=?", hash).run();
    return new Response("{}", {
      headers: { ...privateHeaders, "Set-Cookie": cookie("session", "", 0) },
    });
  }
  return { user, hash };
}
