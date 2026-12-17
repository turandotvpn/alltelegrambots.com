/**
 * GitHub importer: finds bot lists in repositories via the search API.
 * Requires GITHUB_TOKEN for meaningful rate limits (60 req/h unauthenticated).
 * Fetches README / JSON / YAML files and extracts candidates.
 */
import { politeFetch } from "../http.js";
import { extractCandidates } from "../extract/extract.js";
import { recordCandidate, ensureSource } from "../store.js";
import { saveCheckpoint, type Job } from "../queue/index.js";

const SOURCE_NAME = "github";
const QUERIES = [
  "awesome telegram bots",
  "telegram bot directory",
  "telegram bots list",
  "telegram bot list json",
];

interface RepoSearchResponse {
  items?: Array<{ full_name: string; default_branch?: string; html_url: string }>;
}

export async function importGithub(job: Job): Promise<string | undefined> {
  await ensureSource(SOURCE_NAME, "github", "https://github.com");
  const token = process.env.GITHUB_TOKEN;
  const headers: Record<string, string> = { accept: "application/vnd.github+json" };
  if (token) headers.authorization = `Bearer ${token}`;

  const startQuery = job.cursor ? Number(job.cursor) : 0;
  let processed = 0;

  for (let q = startQuery; q < QUERIES.length; q++) {
    const query = QUERIES[q]!;
    const searchUrl = `https://api.github.com/search/repositories?q=${encodeURIComponent(query)}&per_page=30`;
    const res = await fetch(searchUrl, { headers, signal: AbortSignal.timeout(20_000) });
    if (!res.ok) {
      console.warn(`[github] search failed for "${query}": HTTP ${res.status}`);
      continue;
    }
    const data = (await res.json()) as RepoSearchResponse;
    const repos = data.items ?? [];
    console.log(`[github] "${query}": ${repos.length} repos`);

    for (const repo of repos) {
      // fetch README raw
      const readmeUrl = `https://raw.githubusercontent.com/${repo.full_name}/${repo.default_branch ?? "main"}/README.md`;
      try {
        const r = await politeFetch(readmeUrl, { retries: 1 });
        if (r.ok) {
          const text = await r.text();
          for (const c of extractCandidates(text)) {
            if (c.kind !== "bot_candidate") continue;
            await recordCandidate({
              username: c.username,
              sourceName: SOURCE_NAME,
              sourceUrl: repo.html_url,
              kind: c.kind,
            });
            processed++;
          }
        }
      } catch {
        // repo has no README at that branch — skip silently
      }
    }
    await saveCheckpoint(job.id, String(q + 1), processed);
    processed = 0;
  }
  return undefined;
}
