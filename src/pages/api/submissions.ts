import type { APIRoute } from "astro";
import { db } from "../../core/db/index.js";
import { botSubmissions } from "../../core/db/schema.js";
import { userFromSessionToken, tokenFromCookies } from "../../core/auth/service.js";
import { normalizeUsername, isValidUsername } from "../../core/extract/username.js";

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json" } });
}

/** Create a submission (auth required). Validation mirrors discovery rules. */
export const POST: APIRoute = async ({ request }) => {
  const user = await userFromSessionToken(tokenFromCookies(request.headers.get("cookie")));
  if (!user) return json({ error: "auth required" }, 401);

  const body = await request.json().catch(() => null) as
    | { username?: string; name?: string; description?: string; category?: string }
    | null;
  if (!body?.username) return json({ error: "username required" }, 400);

  const username = normalizeUsername(body.username);
  if (!username || !isValidUsername(username)) {
    return json({ error: "invalid bot username (must end with 'bot', 4+ chars, letters/digits/_)" }, 400);
  }

  const [row] = await db
    .insert(botSubmissions)
    .values({
      userId: user.id,
      username,
      name: body.name?.slice(0, 200) ?? null,
      description: body.description?.slice(0, 2000) ?? null,
      category: body.category?.slice(0, 60) ?? null,
    })
    .returning({ id: botSubmissions.id });

  return json({ ok: true, submissionId: row!.id });
};
