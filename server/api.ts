import { publish } from "./education.ts";
import { origin, previousOrigin } from "../shared/domains.ts";
import { context, fail, type Database } from "./context.ts";
import { authorize, authenticate } from "./routes/auth.ts";
import { devices, pairDevice } from "./routes/devices.ts";
import { progress } from "./routes/progress.ts";
export async function api(
  request: Request,
  db: Database,
  defer?: (task: Promise<void>) => void,
) {
  const ctx = context(request, db);
  const { url, path, get } = ctx;
  if (url.origin !== origin && url.origin !== previousOrigin) return fail(403);
  if (!get && request.method !== "POST") return fail(405);
  const login = await authorize(ctx);
  if (login) return login;
  const device = path.startsWith("/api/device/");
  if (!get && !device && request.headers.get("Origin") !== url.origin)
    return fail(403);
  if (
    !get &&
    !request.headers.get("Content-Type")?.startsWith("application/json")
  )
    return fail(415);
  if (!get && path === "/api/device/pair") return pairDevice(ctx);
  const auth = await authenticate(ctx, device);
  if (auth instanceof Response) return auth;
  const res =
    (await devices(ctx, auth.user)) ??
    (await progress(ctx, auth.user, auth.hash, device));
  if (
    res.ok &&
    (path === "/api/me" ||
      path.endsWith("/favorites") ||
      path.endsWith("/study") ||
      path.endsWith("/catalog"))
  ) {
    const task = publish(ctx, auth.user.owner, !get).catch(() => {
      console.warn("Chess summary pending");
    });
    if (defer) defer(task);
    else await task;
  }
  return res;
}
