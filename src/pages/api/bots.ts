import type { APIRoute } from "astro";
import { pool } from "../../core/db/index.js";

export const GET: APIRoute = async ({ url }) => {
  const q = (url.searchParams.get("q") ?? "").trim();
  const status = url.searchParams.get("status") ?? "";
  const category = url.searchParams.get("category") ?? "";
  const language = url.searchParams.get("language") ?? "";
  const page = Math.max(1, Number(url.searchParams.get("page") ?? "1") || 1);
  const perPage = Math.min(100, Math.max(1, Number(url.searchParams.get("limit") ?? "50") || 50));
  const sort = url.searchParams.get("sort") ?? "first_seen";
  const order = url.searchParams.get("order") === "asc" ? "asc" : "desc";
  const sortCol = { first_seen: "first_seen_at", username: "username", name: "name" }[sort] ?? "first_seen_at";

  const params: unknown[] = [];
  const where: string[] = ["1=1"];
  if (q) {
    params.push(`%${q}%`);
    where.push(`(username ilike $${params.length} or name ilike $${params.length} or coalesce(about,'') ilike $${params.length} or coalesce(description,'') ilike $${params.length})`);
  }
  if (status) { params.push(status); where.push(`verification_status = $${params.length}`); }
  if (category) { params.push(category); where.push(`category = $${params.length}`); }
  if (language) { params.push(language); where.push(`language = $${params.length}`); }

  const { rows } = await pool.query(
    `select username, telegram_id, name, about, category, language, verification_status, is_active,
            first_seen_at, last_checked_at
     from bots where ${where.join(" and ")}
     order by ${sortCol} ${order} limit $${params.length + 1} offset $${params.length + 2}`,
    [...params, perPage, (page - 1) * perPage],
  );
  const { rows: cnt } = await pool.query(
    `select count(*)::int as n from bots where ${where.join(" and ")}`, params,
  );

  return new Response(
    JSON.stringify({ total: cnt[0]!.n, page, limit: perPage, items: rows }, null, 2),
    { headers: { "content-type": "application/json" } },
  );
};
