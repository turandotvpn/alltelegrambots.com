/**
 * BotoStore importer.
 * Bulk path: sitemap index (26 files × ~1000 URLs) → card URLs /c/<username>.
 * Extracts bot usernames from card URLs; each card page is NOT fetched during
 * import (expensive) — usernames alone go to the candidate queue for
 * verification, which fetches t.me (canonical) instead.
 */
import { politeFetch } from "../http.js";
import { extractCandidates } from "../extract/extract.js";
import { recordCandidate, ensureSource, bumpSourceCrawled } from "../store.js";
import { enqueue, saveCheckpoint, completeJob, failJob, type Job } from "../queue/index.js";

const BASE = "https://botostore.com";
const SOURCE_NAME = "botostore";

export async function importBotostoreSitemap(job: Job): Promise<string | undefined> {
  const sourceId = await ensureSource(SOURCE_NAME, "directory", BASE);
  const startFile = job.cursor ? Number(job.cursor) : 1;

  const indexRes = await politeFetch(`${BASE}/sitemap.xml`);
  const indexXml = await indexRes.text();
  const files = [...indexXml.matchAll(/<loc>(https:\/\/botostore\.com\/_sitemap\/file_\d+\.xml)<\/loc>/g)].map(
    (m) => m[1]!,
  );

  let processed = 0;
  let inserted = 0;

  for (let i = startFile; i <= files.length; i++) {
    const url = files[i - 1];
    if (!url) break;
    const res = await politeFetch(url);
    const xml = await res.text();
    const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]!);

    for (const loc of locs) {
      const m = loc.match(/botostore\.com\/c\/([a-zA-Z0-9_]+)\/?$/);
      if (!m) continue;
      const candidates = extractCandidates(`/c/${m[1]}`);
      for (const c of candidates) {
        if (c.kind !== "bot_candidate") continue;
        const r = await recordCandidate({
          username: c.username,
          sourceName: SOURCE_NAME,
          sourceUrl: loc,
          kind: c.kind,
        });
        if (r.inserted) inserted++;
        processed++;
      }
    }

    // checkpoint after each sitemap file: restart resumes at the next file
    await saveCheckpoint(job.id, String(i + 1), processed);
    processed = 0;
    console.log(`[botostore] sitemap file ${i}/${files.length} done (new candidates so far: ${inserted})`);
  }

  await bumpSourceCrawled(SOURCE_NAME, { last_run_candidates: processed });
  return undefined;
}

export { completeJob, failJob };
