import type { APIRoute } from "astro";
import { userFromSessionToken, tokenFromCookies } from "../../core/auth/service.js";

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json" } });
}

export const GET: APIRoute = async ({ request }) => {
  const user = await userFromSessionToken(tokenFromCookies(request.headers.get("cookie")));
  if (!user) return json({ user: null }, 401);
  return json({
    user: {
      id: user.id,
      telegramId: user.telegramId,
      username: user.username,
      firstName: user.firstName,
      photoUrl: user.photoUrl,
      isAdmin: user.isAdmin,
    },
  });
};
