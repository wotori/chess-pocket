import {
  type Context,
  type Person,
  digest,
  random,
  fail,
  json,
} from "../context.ts";
export async function pairDevice(ctx: Context) {
  const { body, sql, now, saveAccess } = ctx;

  const { code } = await body(96);
  if (typeof code !== "string" || !/^[0-9a-f]{16}$/.test(code)) return fail();
  const user = await sql(
    "DELETE FROM access WHERE digest=? AND kind='code' AND expires>? RETURNING owner,name",
    await digest(code),
    now,
  ).first<Person>();
  if (!user) return fail(401);
  const token = random();
  await (await saveAccess(token, user, "device", 90 * 86400)).run();
  return json({ token, owner: user.owner });
}

export async function devices(ctx: Context, user: Person) {
  const { get, path, sql, db, saveAccess } = ctx;
  const { owner } = user;
  if (!get && path === "/api/pair") {
    const code = Array.from(crypto.getRandomValues(new Uint8Array(8)), (n) =>
      n.toString(16).padStart(2, "0"),
    ).join("");
    await db.batch([
      sql("DELETE FROM access WHERE owner=? AND kind='code'", owner),
      await saveAccess(code, user, "code", 300),
    ]);
    return json({ code });
  }
  if (!get && path === "/api/revoke") {
    await sql(
      "DELETE FROM access WHERE owner=? AND kind IN ('code','device')",
      owner,
    ).run();
    return json({});
  }
  if (get && path === "/api/device/latest") {
    const item = await sql(
      "SELECT game,ply,total,title,result,moves,updated FROM study WHERE owner=? ORDER BY updated DESC LIMIT 1",
      owner,
    ).first();
    return item ? json(item) : fail(404);
  }
}
