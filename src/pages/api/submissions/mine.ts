import type { APIRoute } from "astro";
import { userFromSessionToken, tokenFromCookies } from "../../../core/auth/service.js";
import { db } from "../../../core/db/index.js";
import { botSubmissions } from "../../../core/db/schema.js";
import { eq, desc } from "drizzle-orm";

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json" } });
}

/** List own submissions (auth required). */
export const GET: APIRoute = async ({ request }) => {
  const user = await userFromSessionToken(tokenFromCookies(request.headers.get("cookie")));
  if (!user) return json({ error: "auth required" }, 401);

  const rows = await db
    .select()
    .from(botSubmissions)
    .where(eq(botSubmissions.userId, user.id))
    .orderBy(desc(botSubmissions.createdAt))
    .limit(50);
  return json({ submissions: rows });
};
