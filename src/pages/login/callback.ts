import type { APIRoute } from "astro";
import { consumeLoginToken, SESSION_COOKIE } from "../../core/auth/service.js";

/** Exchange one-shot bot login token for a session cookie, then redirect. */
export const GET: APIRoute = async ({ url, cookies, redirect }) => {
  const token = url.searchParams.get("token");
  if (!token) return redirect("/login?error=missing_token", 302);

  const result = await consumeLoginToken(token);
  if (!result) return redirect("/login?error=token_expired", 302);

  cookies.set(SESSION_COOKIE, result.sessionToken, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 30 * 86_400,
    secure: process.env.APP_DOMAIN?.startsWith("https") ?? false,
  });
  return redirect("/", 302);
};
