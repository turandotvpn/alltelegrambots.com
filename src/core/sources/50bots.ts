/**
 * 50bots importer: category pages (from HTML sitemap) contain cards with
 * @username links and language tags. Static HTML, verified in research.
 */
import { politeFetch } from "../http.js";
import { extractCandidates } from "../extract/extract.js";
import { recordCandidate, ensureSource } from "../store.js";
import { saveCheckpoint, type Job } from "../queue/index.js";

const BASE = "https://50bots.com";
const SOURCE_NAME = "50bots";

export async function import50bots(job: Job): Promise<string | undefined> {
  const sourceId = await ensureSource(SOURCE_NAME, "directory", BASE);

  // 1. category list from HTML sitemap page
  const smRes = await politeFetch(`${BASE}/sitemap/`);
  const smHtml = await smRes.text();
  const categories = [
    ...new Set(
      [...smHtml.matchAll(/href="(\/(?:telegram|utilities|entertainment|games|news|education|social|cryptocurrency|photos-videos|business-and-finance|musical|art-and-fashion|health-and-sport|trading-signals|blogs|job|films-and-series|technologies|policy|other|adult|food|family-and-children|nature|religious|journey|transport|the-property|exchanger|facebook|chats)\/)"/g)].map(
        (m) => m[1]!,
      ),
    ),
  ];
  console.log(`[50bots] ${categories.length} categories found`);

  const startIdx = job.cursor ? Number(job.cursor) : 0;
  let processed = 0;

  for (let i = startIdx; i < categories.length; i++) {
    const cat = categories[i]!;
    let page = 1;
    for (;;) {
      const url = page === 1 ? `${BASE}${cat}` : `${BASE}${cat}page/${page}/`;
      const res = await politeFetch(url);
      if (res.status === 404) break;
      const html = await res.text();
      const cards = extractCandidates(html);
      if (cards.length === 0) break;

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
      page++;
      if (page > 100) break; // safety bound
    }
    await saveCheckpoint(job.id, String(i + 1), processed);
    processed = 0;
    console.log(`[50bots] category ${cat} done (${i + 1}/${categories.length})`);
  }
  return undefined;
}
