import type { APIRoute } from "astro";
import { pool } from "../../core/db/index.js";

export const GET: APIRoute = async () => {
  const { rows } = await pool.query(`
    select name, type, status,
      (select count(distinct bs.bot_id)::int from bot_sources bs where bs.source_id = s.id) as unique_bots,
      last_crawled_at
    from sources s order by unique_bots desc
  `);
  return new Response(JSON.stringify({ sources: rows }, null, 2), {
    headers: { "content-type": "application/json" },
  });
};
