import type { APIRoute } from "astro";
import { pool } from "../../../core/db/index.js";
;

export const GET: APIRoute = async ({ params }) => {
  const key = params.username!;
  const byUsername = await pool.query(
    `select b.*, (select json_agg(json_build_object('source', s.name, 'url', bs.source_url, 'discovered_at', bs.discovered_at))
                  from bot_sources bs join sources s on s.id = bs.source_id where bs.bot_id = b.id) as sources
     from bots b where username = $1 or id::text = $1`,
    [key],
  );
  if (byUsername.rows.length === 0) {
    return new Response(JSON.stringify({ error: "not found" }), { status: 404 });
  }
  return new Response(JSON.stringify(byUsername.rows[0], null, 2), {
    headers: { "content-type": "application/json" },
  });
};
