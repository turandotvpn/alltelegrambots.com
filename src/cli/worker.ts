/**
 * Main worker loop:
 *  1. requeue stale running jobs (crash recovery)
 *  2. process queued crawl jobs (botostore / 50bots / telegramic / github)
 *  3. verify pending candidates in batches
 * Exits after all work drains (so `docker compose run` style flows terminate),
 * unless LOOP=1 for continuous mode.
 */
import { db } from "../core/db/index.js";
import { discoveryCandidates } from "../core/db/schema.js";
import { eq, isNull, or, sql } from "drizzle-orm";
import { claimJob, completeJob, failJob, requeueStale } from "../core/queue/index.js";
import { importBotostoreSitemap } from "../core/sources/botostore.js";
import { import50bots } from "../core/sources/50bots.js";
import { importTelegramic } from "../core/sources/telegramic.js";
import { importGithub } from "../core/sources/github.js";
import { importBotsarchive } from "../core/sources/botsarchive.js";
import { VerifyEngine } from "../core/verify/engine.js";
import { pool } from "../core/db/index.js";

const CRAWLERS: Record<string, (job: import("../core/queue/index.js").Job) => Promise<string | undefined>> = {
  botostore: importBotostoreSitemap,
  "50bots": import50bots,
  telegramic: importTelegramic,
  github: importGithub,
  botsarchive: importBotsarchive,
};

async function main() {
  const loop = process.env.LOOP === "1";
  const verify = new VerifyEngine();
  await verify.init();
  await requeueStale();

  do {
    // --- crawl jobs ---
    let job = await claimJob();
    while (job) {
      console.log(`[worker] job #${job.id} type=${job.jobType} attempt=${job.attempts}`);
      const crawler = CRAWLERS[job.jobType];
      try {
        if (crawler) {
          const cursor = await crawler(job);
          await completeJob(job.id, cursor, 0);
        } else if (job.jobType === "verify_batch") {
          const res = await verify.processBatch(100);
          console.log(
            `[worker] verify batch: +${res.verified} bots, ${res.rejected} rejected, ${res.retry} retry`,
          );
          await completeJob(job.id);
        } else {
          await failJob(job.id, `unknown job type: ${job.jobType}`, job.maxAttempts, job.attempts);
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        console.error(`[worker] job #${job.id} failed: ${msg}`);
        await failJob(job.id, msg, job.maxAttempts, job.attempts);
      }
      job = await claimJob();
    }

    // --- verify candidates directly if any remain pending ---
    let pass = 0;
    for (;;) {
      const [pending] = await db
        .select({ n: sql<number>`count(*)::int` })
        .from(discoveryCandidates)
        .where(or(eq(discoveryCandidates.status, "pending"), isNull(discoveryCandidates.status)));
      if ((pending?.n ?? 0) === 0) break;

      pass++;
      console.log(`[worker] verify pass ${pass}: ${pending!.n} pending...`);
      const res = await verify.processBatch(500);
      console.log(
        `[worker] verify: +${res.verified} bots, ${res.rejected} rejected, ${res.retry} retry`,
      );
      // stop when a full batch made no progress (all retries exhausted)
      if (res.verified + res.rejected === 0) {
        console.log("[worker] no forward progress, stopping verification");
        break;
      }
      if (!loop) continue; // drain everything in one-shot mode
    }

    if (!loop) break;
    await new Promise((r) => setTimeout(r, 30_000));
  } while (true);

  console.log("[worker] done");
  await pool.end();
}

main().catch((err) => {
  console.error("[worker] fatal:", err);
  process.exit(1);
});
