/** Enqueue all import jobs for the known sources. Run before the worker. */
import { ensureSource } from "../core/store.js";
import { enqueue } from "../core/queue/index.js";
import { pool } from "../core/db/index.js";

async function main() {
  const which = process.argv[2] ?? "all";
  const tasks: Array<[string, string, number]> = [
    ["botostore", "botostore", 10],
    ["50bots", "50bots", 20],
    ["telegramic", "telegramic", 30],
    ["github", "github", 40],
    ["botsarchive", "botsarchive", 25],
  ];

  for (const [name, jobType, priority] of tasks) {
    if (which !== "all" && which !== name) continue;
    await ensureSource(name, name === "github" ? "github" : "directory", null);
    const id = await enqueue({ jobType, priority });
    console.log(`[seed] enqueued ${name} import as job #${id}`);
  }
  await pool.end();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
