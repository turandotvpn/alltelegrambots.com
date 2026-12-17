import { db, pool } from "./index";
import { migrate } from "drizzle-orm/node-postgres/migrator";

async function main() {
  console.log("[migrate] applying migrations...");
  await migrate(db, { migrationsFolder: "./drizzle" });
  console.log("[migrate] done");
  await pool.end();
}

main().catch((err) => {
  console.error("[migrate] failed:", err);
  process.exit(1);
});
