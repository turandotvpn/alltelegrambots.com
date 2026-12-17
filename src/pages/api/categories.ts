import type { APIRoute } from "astro";
import { pool } from "../../core/db/index.js";

export const GET: APIRoute = async () => {
  const { rows } = await pool.query(`
    select category, count(*)::int as bots from bots
    where verification_status = 'bot' and category is not null
    group by category order by count(*) desc
  `);
  return new Response(JSON.stringify({ categories: rows }, null, 2), {
    headers: { "content-type": "application/json" },
  });
};
