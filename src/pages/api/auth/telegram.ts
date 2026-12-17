import type { APIRoute } from "astro";
import { verifyWidgetData, upsertUser, createSession, SESSION_COOKIE } from "../../../core/auth/service.js";

/**
 * Telegram Login Widget callback (GET with query params, per auth.md §1.2).
 * Verifies HMAC, upserts user, sets httpOnly session cookie, redirects home.
 */
export const GET: APIRoute = async ({ url, cookies, redirect }) => {
  const data: Record<string, string> = {};
  url.searchParams.forEach((v, k) => (data[k] = v));

  if (!verifyWidgetData(data)) {
    return redirect("/login?error=invalid_signature", 302);
  }

  try {
    const user = await upsertUser({
      telegramId: data.id,
      username: data.username,
      firstName: data.first_name,
      lastName: data.last_name,
      photoUrl: data.photo_url,
    });
    const token = await createSession(user.id);
    cookies.set(SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 30 * 86_400,
      secure: process.env.APP_DOMAIN?.startsWith("https") ?? false,
    });
    return redirect("/", 302);
  } catch (err) {
    console.error("[auth] widget callback failed:", err);
    return redirect("/login?error=internal", 302);
  }
};
