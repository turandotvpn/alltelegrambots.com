import type { APIRoute } from "astro";
import { userFromSessionToken, destroySession, tokenFromCookies, SESSION_COOKIE } from "../../../core/auth/service.js";

export const POST: APIRoute = async ({ request, cookies, redirect }) => {
  const token = tokenFromCookies(request.headers.get("cookie"));
  if (token) await destroySession(token);
  cookies.delete(SESSION_COOKIE, { path: "/" });
  return redirect("/", 302);
};
