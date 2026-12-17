/** CLI: rule-based classification of verified bots (category + language). */
import { classifyBatch } from "../core/classify/rules.js";
import { pool } from "../core/db/index.js";

async function main() {
  const batch = Number(process.argv[2] ?? "2000");
  console.log(`[classify] processing up to ${batch} bots...`);
  const results = await classifyBatch(batch);

  const byCategory: Record<string, number> = {};
  const byLanguage: Record<string, number> = {};
  for (const r of results) {
    byCategory[r.category ?? "—"] = (byCategory[r.category ?? "—"] ?? 0) + 1;
    const l = r.language ?? "—";
    byLanguage[l] = (byLanguage[l] ?? 0) + 1;
  }

  console.log("[classify] categories:", byCategory);
  console.log("[classify] languages:", byLanguage);
  console.log(`[classify] done: ${results.length} bots processed`);
  await pool.end();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
