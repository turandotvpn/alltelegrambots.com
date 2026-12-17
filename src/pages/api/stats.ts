import type { APIRoute } from "astro";
import { pool } from "../../core/db/index.js";

export const GET: APIRoute = async () => {
  const { rows } = await pool.query(`
    select
      (select count(*)::int from discovery_candidates) as total_candidates,
      (select count(*)::int from discovery_candidates where status='pending') as pending_candidates,
      (select count(*)::int from bots) as known_accounts,
      (select count(*)::int from bots where verification_status='bot') as confirmed_bots,
      (select count(*)::int from bots where verification_status='bot' and is_active) as active_bots,
      (select count(*)::int from bots where verification_status='bot' and first_seen_at > now() - interval '1 day') as new_today,
      (select count(*)::int from bots where verification_status='bot' and first_seen_at > now() - interval '7 days') as new_week,
      (select count(*)::int from tg_channels) as channel_seeds
  `);
  return new Response(JSON.stringify(rows[0], null, 2), {
    headers: { "content-type": "application/json" },
  });
};
