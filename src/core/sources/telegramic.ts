/**
 * Telegramic importer: public /bots/ HTML listing.
 * API v1 requires a creator token, so we use the public pages only.
 */
import { politeFetch } from "../http.js";
import { extractCandidates } from "../extract/extract.js";
import { recordCandidate, ensureSource } from "../store.js";
import { saveCheckpoint, type Job } from "../queue/index.js";

const BASE = "https://telegramic.org";
const SOURCE_NAME = "telegramic";

export async function importTelegramic(job: Job): Promise<string | undefined> {
  await ensureSource(SOURCE_NAME, "directory", BASE);
  const startPage = job.cursor ? Number(job.cursor) : 1;

  for (let page = startPage; ; page++) {
    const url = page === 1 ? `${BASE}/bots/` : `${BASE}/bots/?page=${page}`;
    const res = await politeFetch(url);
    if (res.status === 404) break;
    const html = await res.text();
    const cards = extractCandidates(html);
    if (cards.length === 0) break;

    let processed = 0;
    for (const c of cards) {
      if (c.kind !== "bot_candidate") continue;
      await recordCandidate({
        username: c.username,
        sourceName: SOURCE_NAME,
        sourceUrl: url,
        kind: c.kind,
      });
      processed++;
    }
    await saveCheckpoint(job.id, String(page + 1), processed);
    console.log(`[telegramic] page ${page}: ${processed} candidates`);
  }
  return undefined;
}
