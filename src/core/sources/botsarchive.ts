/**
 * BotsArchive importer.
 * API: https://api.botsarchive.com/getBot.php?bot_id=N (JSON, no auth).
 * IDs are sparse (gaps up to several hundred), archive spans ~1..6000+.
 * We scan the ID range in a job with checkpointing; each response carries
 * category tags which we store for classification.
 */
import { politeFetch } from "../http.js";
import { normalizeUsername } from "../extract/username.js";
import { recordCandidate, ensureSource } from "../store.js";
import { saveCheckpoint, completeJob, type Job } from "../queue/index.js";
import { db } from "../db/index.js";
import { botCategories, bots } from "../db/schema.js";
import { eq } from "drizzle-orm";

const SOURCE_NAME = "botsarchive";
const API = "https://api.botsarchive.com/getBot.php";
// generous upper bound: sparse IDs; scanning is cheap (1 req/id, 300ms pacing)
const MAX_ID = 8000;
const START_ID = job_cursor0();

function job_cursor0() {
  return 1;
}

interface ArchiveBot {
  ok: number;
  result?: {
    id: number;
    name: string;
    username: string;
    description: string | null;
    category: string[];
    inline: number;
    groups: number;
    stars: number;
  };
}

export async function importBotsarchive(job: Job): Promise<string | undefined> {
  await ensureSource(SOURCE_NAME, "directory", "https://botsarchive.com");
  const startId = job.cursor ? Number(job.cursor) : START_ID;

  for (let id = startId; id <= MAX_ID; id++) {
    let processed = 0;
    try {
      const res = await politeFetch(`${API}?bot_id=${id}`, { delayMs: 350 });
      if (!res.ok) continue;
      const data = (await res.json()) as ArchiveBot;
      if (data.ok === 1 && data.result) {
        const b = data.result;
        const username = normalizeUsername(b.username ?? "");
        if (username && username.endsWith("bot")) {
          await recordCandidate({
            username,
            sourceName: SOURCE_NAME,
            sourceUrl: `https://api.botsarchive.com/getBot.php?bot_id=${id}`,
            kind: "bot_candidate",
          });

          // store archive's own categories on the bot if it's already verified
          const [bot] = await db.select({ id: bots.id }).from(bots).where(eq(bots.username, username));
          if (bot && Array.isArray(b.category)) {
            for (const cat of b.category.slice(0, 3)) {
              await db
                .insert(botCategories)
                .values({ botId: bot.id, category: cat, confidence: 0.9 })
                .onConflictDoNothing();
            }
          }
          processed++;
        }
      }
    } catch {
      // transient network error on one ID — continue the scan
    }
    if (id % 20 === 0) {
      await saveCheckpoint(job.id, String(id + 1), processed);
      processed = 0;
    }
  }
  await completeJob(job.id, undefined, 0);
  return undefined;
}
