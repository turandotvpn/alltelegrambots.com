/** Verify approved submissions that are not yet in the catalog (bridge). */
import { VerifyEngine } from "../core/verify/engine.js";
import { pool } from "../core/db/index.js";

async function main() {
  const engine = new VerifyEngine();
  await engine.init();

  const approved = await db_selectApproved();
  console.log(`[bridge] ${approved.length} approved submissions to verify`);

  for (const sub of approved) {
    const res = await engine.verifyCandidate(sub.username, null, `submission#${sub.id}`);
    console.log(`[bridge] @${sub.username}: ${res.status}`);

    if (res.status === "bot") {
      const [bot] = await pool.query("select id from bots where username = $1", [sub.username]).then((r) => r.rows);
      if (bot) {
        const [src] = await pool
          .query(
            `insert into sources (name, type) values ('user-submission', 'website')
             on conflict (name) do update set status='active' returning id`,
          )
          .then((r) => r.rows);
        await pool.query(
          `insert into bot_sources (bot_id, source_id, source_url) values ($1, $2, $3)
           on conflict do nothing`,
          [bot.id, src.id, `submission#${sub.id} by tg:${sub.userId ?? "?"}`],
        );
        console.log(`[bridge] provenance linked for @${sub.username}`);
      }
    }
  }
  await pool.end();
}

async function db_selectApproved() {
  // approved submissions whose bot is not yet a verified catalog entry
  const { rows } = await pool.query(`
    select s.id, s.username, s.user_id as "userId"
    from bot_submissions s
    left join bots b on b.username = s.username and b.verification_status = 'bot'
    where s.status = 'approved' and b.id is null
  `);
  return rows;
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
