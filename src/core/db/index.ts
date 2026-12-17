import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

const connectionString =
  process.env.DATABASE_URL ?? "postgres://tbde:tbde@localhost:5432/tbde";

export const pool = new Pool({ connectionString, max: 10 });

export const db = drizzle(pool);

export type Db = typeof db;
