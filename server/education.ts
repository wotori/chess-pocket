import { issuer } from "../shared/domains.ts";
import type { Context } from "./context.ts";

// This credential is issued by Learn Chinese for a single profile. Never expose
// it in /me, in device responses, or in a browser redirect.
export async function publish(ctx: Context, owner: string, changed: boolean) {
  const { sql, now } = ctx;
  if (changed)
    await sql(
      "UPDATE education_export SET revision=max(revision+1,?) WHERE owner=?",
      now,
      owner,
    ).run();
  const job = await sql(
    "SELECT capability,revision FROM education_export WHERE owner=? AND sent<revision",
    owner,
  ).first<{ capability: string; revision: number }>();
  if (!job) return;
  const stats = await sql(
    "SELECT count(*) AS studied,coalesce(sum(completed),0) AS completed FROM study WHERE owner=?",
    owner,
  ).first<{ studied: number; completed: number }>();
  const { results } = await sql(
    "SELECT game FROM favorite WHERE owner=? ORDER BY game",
    owner,
  ).all<{ game: number }>();
  const response = await fetch(issuer + "/api/education/chess", {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(6000),
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + job.capability,
    },
    body: JSON.stringify({
      ...stats,
      revision: job.revision,
      favorites: results.map((r) => r.game),
    }),
  });
  if (response.ok)
    await sql(
      "UPDATE education_export SET sent=max(sent,?) WHERE owner=? AND capability=?",
      job.revision,
      owner,
      job.capability,
    ).run();
}
