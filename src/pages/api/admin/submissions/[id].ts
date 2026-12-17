import type { APIRoute } from "astro";
import { db } from "../../../../core/db/index.js";
import { botSubmissions, bots, botSources, sources } from "../../../../core/db/schema.js";
import { userFromSessionToken, tokenFromCookies } from "../../../../core/auth/service.js";
import { eq } from "drizzle-orm";

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json" } });
}

/**
 * Admin moderation: approve/reject a submission.
 * Approve attaches provenance if the bot already exists in the catalog;
 * otherwise the discovery worker will verify it when the next import runs.
 */
export const POST: APIRoute = async ({ request, params }) => {
  const user = await userFromSessionToken(tokenFromCookies(request.headers.get("cookie")));
  if (!user?.isAdmin) return json({ error: "admin only" }, 403);

  const id = Number(params.id);
  if (!id) return json({ error: "bad id" }, 400);

  const body = await request.json().catch(() => null) as
    | { action?: "approve" | "reject"; note?: string }
    | null;
  if (body?.action !== "approve" && body?.action !== "reject") {
    return json({ error: "action must be approve|reject" }, 400);
  }

  const [sub] = await db.select().from(botSubmissions).where(eq(botSubmissions.id, id));
  if (!sub) return json({ error: "not found" }, 404);
  if (sub.status !== "pending") return json({ error: "already reviewed" }, 409);

  await db
    .update(botSubmissions)
    .set({
      status: body.action === "approve" ? "approved" : "rejected",
      adminNote: body.note ?? null,
      reviewedAt: new Date(),
    })
    .where(eq(botSubmissions.id, id));

  if (body.action === "approve") {
    const [src] = await db
      .insert(sources)
      .values({ name: "user-submission", type: "website", url: null })
      .onConflictDoUpdate({ target: sources.name, set: { status: "active" } })
      .returning({ id: sources.id });

    const [bot] = await db.select({ id: bots.id }).from(bots).where(eq(bots.username, sub.username));
    if (bot) {
      await db
        .insert(botSources)
        .values({
          botId: bot.id,
          sourceId: src!.id,
          sourceUrl: `submission#${sub.id} by tg:${sub.userId ?? "?"}`,
        })
        .onConflictDoNothing();
    }
  }

  return json({ ok: true, action: body.action });
};
