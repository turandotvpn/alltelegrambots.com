/**
 * PostgreSQL-backed job queue using FOR UPDATE SKIP LOCKED.
 * Workers of any number of processes can safely pull jobs concurrently.
 */
import { db } from "../db/index.js";
import { discoveryJobs, discoveryCandidates } from "../db/schema.js";
import { and, eq, lte, sql, asc } from "drizzle-orm";

export interface Job {
  id: number;
  jobType: string;
  payload: Record<string, unknown>;
  cursor: string | null;
  attempts: number;
  maxAttempts: number;
}

export async function enqueue(job: {
  jobType: string;
  payload?: Record<string, unknown>;
  sourceId?: number;
  priority?: number;
  maxAttempts?: number;
}): Promise<number> {
  const [row] = await db
    .insert(discoveryJobs)
    .values({
      jobType: job.jobType,
      payload: job.payload ?? {},
      sourceId: job.sourceId ?? null,
      priority: job.priority ?? 100,
      maxAttempts: job.maxAttempts ?? 3,
    })
    .returning({ id: discoveryJobs.id });
  return row!.id;
}

/** Atomically claim one runnable job (or null). */
export async function claimJob(): Promise<Job | null> {
  const res = await db.execute(sql`
    with picked as (
      select id from discovery_jobs
      where status = 'queued' and run_after <= now()
      order by priority asc, id asc
      limit 1
      for update skip locked
    )
    update discovery_jobs j
    set status = 'running', started_at = coalesce(j.started_at, now()),
        attempts = j.attempts + 1
    from picked
    where j.id = picked.id
    returning j.id, j.job_type as "jobType", j.payload, j.cursor, j.attempts, j.max_attempts as "maxAttempts"
  `);
  const row = (res.rows as Job[])[0];
  return row ?? null;
}

export async function completeJob(id: number, cursor?: string, processedDelta = 0) {
  await db
    .update(discoveryJobs)
    .set({
      status: "done",
      cursor: cursor ?? null,
      finishedAt: new Date(),
      processedCount: sql`${discoveryJobs.processedCount} + ${processedDelta}`,
    })
    .where(eq(discoveryJobs.id, id));
}

export async function saveCheckpoint(id: number, cursor: string, processedDelta = 0) {
  await db
    .update(discoveryJobs)
    .set({
      cursor,
      processedCount: sql`${discoveryJobs.processedCount} + ${processedDelta}`,
    })
    .where(eq(discoveryJobs.id, id));
}

/** Retry with exponential backoff, or fail permanently. */
export async function failJob(id: number, error: string, maxAttempts: number, attempts: number) {
  if (attempts >= maxAttempts) {
    await db
      .update(discoveryJobs)
      .set({ status: "failed", error, finishedAt: new Date() })
      .where(eq(discoveryJobs.id, id));
  } else {
    const backoffSec = Math.min(2 ** attempts * 60, 6 * 3600); // 2m, 4m, 8m ... max 6h
    await db
      .update(discoveryJobs)
      .set({
        status: "queued",
        error,
        runAfter: new Date(Date.now() + backoffSec * 1000),
      })
      .where(eq(discoveryJobs.id, id));
  }
}

/** Requeue interrupted 'running' jobs after a worker restart. */
export async function requeueStale(maxAgeMinutes = 30) {
  const cutoff = new Date(Date.now() - maxAgeMinutes * 60_000);
  await db
    .update(discoveryJobs)
    .set({ status: "queued" })
    .where(and(eq(discoveryJobs.status, "running"), lte(discoveryJobs.startedAt, cutoff)));
}

export { discoveryCandidates, discoveryJobs, asc };
