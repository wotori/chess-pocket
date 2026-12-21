import { origin } from "../shared/protocol.ts";
import { context, fail, type Database } from "./context.ts";
import { authorize, authenticate } from "./routes/auth.ts";
import { devices, pairDevice } from "./routes/devices.ts";
import { progress } from "./routes/progress.ts";
export async function api(request: Request, db: Database) {
  const ctx = context(request, db);
  const { url, path, get } = ctx;
  if (url.origin !== origin) return fail(403);
  if (!get && request.method !== "POST") return fail(405);
  const login = await authorize(ctx);
  if (login) return login;
  const device = path.startsWith("/api/device/");
  if (!get && !device && request.headers.get("Origin") !== origin)
    return fail(403);
  if (
    !get &&
    !request.headers.get("Content-Type")?.startsWith("application/json")
  )
    return fail(415);
  if (!get && path === "/api/device/pair") return pairDevice(ctx);
  const auth = await authenticate(ctx, device);
  if (auth instanceof Response) return auth;
  return (
    (await devices(ctx, auth.user)) ??
    progress(ctx, auth.user, auth.hash, device)
  );
}
