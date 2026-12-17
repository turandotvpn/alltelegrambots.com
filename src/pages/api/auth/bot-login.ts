import type { APIRoute } from "astro";
import { issueLoginToken } from "../../../core/auth/service.js";

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json" } });
}

/**
 * Bot /start flow (auth.md §2.1): the bot calls this with its shared token
 * to get a one-shot login link token. Guarded by a shared secret, not public.
 */
export const POST: APIRoute = async ({ request }) => {
  const body = await request.json().catch(() => null) as
    | { token?: string; telegramId?: string; username?: string; firstName?: string; lastName?: string; photoUrl?: string }
    | null;

  const shared = process.env.BOT_SHARED_SECRET;
  if (!shared || body?.token !== shared) {
    return json({ error: "unauthorized" }, 401);
  }
  if (!body.telegramId) {
    return json({ error: "telegramId required" }, 400);
  }

  const loginToken = await issueLoginToken({
    telegramId: body.telegramId,
    username: body.username,
    firstName: body.firstName,
    lastName: body.lastName,
    photoUrl: body.photoUrl,
  });
  return json({ loginToken });
};
