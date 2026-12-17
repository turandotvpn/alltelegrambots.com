/** Print discovery statistics (KPI view). */
import { db, pool } from "../core/db/index.js";
import { bots, discoveryCandidates, sources, botSources } from "../core/db/schema.js";
import { sql, eq, desc, gte } from "drizzle-orm";

async function main() {
  const [totals] = await db
    .select({
      candidates: sql<number>`count(*)::int`,
      verified: sql<number>`count(*) filter (where status = 'verified')::int`,
      pending: sql<number>`count(*) filter (where status = 'pending')::int`,
      rejected: sql<number>`count(*) filter (where status = 'rejected')::int`,
    })
    .from(discoveryCandidates);

  const [botStats] = await db
    .select({
      total: sql<number>`count(*)::int`,
      confirmedBots: sql<number>`count(*) filter (where verification_status = 'bot')::int`,
      activeBots: sql<number>`count(*) filter (where verification_status = 'bot' and is_active)::int`,
      notFound: sql<number>`count(*) filter (where verification_status = 'not_found')::int`,
      unknown: sql<number>`count(*) filter (where verification_status = 'unknown')::int`,
      users: sql<number>`count(*) filter (where verification_status = 'user')::int`,
      channelsGroups: sql<number>`count(*) filter (where verification_status in ('channel','group'))::int`,
      newToday: sql<number>`count(*) filter (where verification_status='bot' and first_seen_at > now() - interval '1 day')::int`,
      newWeek: sql<number>`count(*) filter (where verification_status='bot' and first_seen_at > now() - interval '7 days')::int`,
    })
    .from(bots);

  const byCategory = await db
    .select({ category: bots.category, n: sql<number>`count(*)::int` })
    .from(bots)
    .where(eq(bots.verificationStatus, "bot"))
    .groupBy(bots.category)
    .orderBy(desc(sql`count(*)`))
    .limit(15);

  const byLanguage = await db
    .select({ language: bots.language, n: sql<number>`count(*)::int` })
    .from(bots)
    .where(eq(bots.verificationStatus, "bot"))
    .groupBy(bots.language)
    .orderBy(desc(sql`count(*)`))
    .limit(10);

  // source productivity: unique verified bots per source
  const sourceProductivity = await db
    .select({
      name: sources.name,
      type: sources.type,
      hits: sql<number>`count(bot_sources.bot_id)::int`,
      uniqueBots: sql<number>`count(distinct bot_sources.bot_id)::int`,
    })
    .from(sources)
    .leftJoin(botSources, eq(botSources.sourceId, sources.id))
    .groupBy(sources.id, sources.name, sources.type)
    .orderBy(desc(sql`count(distinct bot_sources.bot_id)`));

  const recent = await db
    .select({ username: bots.username, name: bots.name, firstSeen: bots.firstSeenAt })
    .from(bots)
    .where(eq(bots.verificationStatus, "bot"))
    .orderBy(desc(bots.firstSeenAt))
    .limit(10);

  console.log("=== TBDE stats ===");
  console.log("Candidates:", JSON.stringify(totals));
  console.log("Bots:      ", JSON.stringify(botStats));
  console.log("\nBy category:", byCategory);
  console.log("\nBy language:", byLanguage);
  console.log("\nSource productivity:", sourceProductivity);
  console.log("\nRecent bots:", recent);

  await pool.end();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
