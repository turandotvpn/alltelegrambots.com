import { and, eq, sql } from "drizzle-orm";
import { db } from "./db/index.js";
import {
  botSources,
  botHistory,
  bots,
  discoveryCandidates,
  sources,
  tgChannels,
} from "./db/schema.js";

export interface RecordInput {
  username: string;
  sourceName: string;
  sourceUrl?: string | null;
  kind: "bot_candidate" | "channel_seed";
}

/** Infer source type from its name for sources created implicitly by importers. */
function sourceTypeGuess(name: string): string {
  if (name === "github") return "github";
  if (["botostore", "50bots", "telegramic", "tgbotlist"].includes(name)) return "directory";
  if (name.startsWith("tg-")) return "telegram_channel";
  return "website";
}

/** Ensure a source row exists, return its id. */
export async function ensureSource(name: string, type: string, url?: string): Promise<number> {
  const [row] = await db
    .insert(sources)
    .values({ name, type, url: url ?? null })
    .onConflictDoUpdate({ target: sources.name, set: { status: "active" } })
    .returning({ id: sources.id });
  return row!.id;
}

/**
 * Record a discovery hit. Deduplicates:
 *  - candidate insert is idempotent per username (unique index)
 *  - repeated hits bump last_seen info / add a new bot_sources row
 */
export async function recordCandidate(input: RecordInput): Promise<{ inserted: boolean }> {
  const sourceId = await ensureSource(input.sourceName, sourceTypeGuess(input.sourceName));

  if (input.kind === "channel_seed") {
    await db
      .insert(tgChannels)
      .values({
        username: input.username,
        kind: "channel",
        sourceId,
        sourceUrl: input.sourceUrl ?? null,
      })
      .onConflictDoNothing({ target: tgChannels.username });
    return { inserted: false };
  }

  const inserted = await db
    .insert(discoveryCandidates)
    .values({
      username: input.username,
      sourceId,
      sourceUrl: input.sourceUrl ?? null,
    })
    .onConflictDoNothing({ target: discoveryCandidates.username })
    .returning({ id: discoveryCandidates.id });

  // Even when the candidate already existed, track the additional provenance
  // on the bot (if it exists) — dedup never loses source history.
  if (inserted.length === 0) {
    await attachSourceToBot(input.username, sourceId, input.sourceUrl);
  }
  return { inserted: inserted.length > 0 };
}

export async function attachSourceToBot(
  username: string,
  sourceId: number,
  sourceUrl?: string | null,
): Promise<void> {
  const [bot] = await db.select({ id: bots.id }).from(bots).where(eq(bots.username, username));
  if (!bot) return;
  await db
    .insert(botSources)
    .values({ botId: bot.id, sourceId, sourceUrl: sourceUrl ?? "(unknown)" })
    .onConflictDoNothing();
}

/**
 * Upsert the canonical bot row after verification. Does not delete anything;
 * field changes go to bot_history.
 */
export async function upsertBot(input: {
  username: string;
  telegramId?: number | null;
  name?: string | null;
  about?: string | null;
  description?: string | null;
  verificationStatus: string;
  isActive: boolean;
}): Promise<number> {
  const existing = await db.select().from(bots).where(eq(bots.username, input.username));

  if (existing.length === 0) {
    const [row] = await db
      .insert(bots)
      .values({
        username: input.username,
        telegramId: input.telegramId ?? null,
        name: input.name ?? null,
        about: input.about ?? null,
        description: input.description ?? null,
        verificationStatus: input.verificationStatus,
        isActive: input.isActive,
        lastCheckedAt: new Date(),
      })
      .returning({ id: bots.id });
    return row!.id;
  }

  const bot = existing[0]!;
  const tracked: Array<[string, unknown, unknown]> = [];
  const changes: Record<string, unknown> = {
    verificationStatus: input.verificationStatus,
    isActive: input.isActive,
    lastCheckedAt: new Date(),
    lastSeenAt: new Date(),
    updatedAt: new Date(),
  };
  if (input.telegramId != null && bot.telegramId !== input.telegramId) {
    changes.telegramId = input.telegramId;
    tracked.push(["telegram_id", bot.telegramId, input.telegramId]);
  }
  if (input.name != null && bot.name !== input.name) {
    changes.name = input.name;
    tracked.push(["name", bot.name, input.name]);
  }
  if (input.about != null && bot.about !== input.about) {
    changes.about = input.about;
    tracked.push(["about", bot.about, input.about]);
  }
  if (input.description != null && bot.description !== input.description) {
    changes.description = input.description;
    tracked.push(["description", bot.description, input.description]);
  }

  await db.update(bots).set(changes).where(eq(bots.id, bot.id));
  for (const [field, oldV, newV] of tracked) {
    await db.insert(botHistory).values({
      botId: bot.id,
      field,
      oldValue: oldV == null ? null : String(oldV),
      newValue: newV == null ? null : String(newV),
    });
  }
  return bot.id;
}

/** Mark a candidate processed (verified/rejected/failed). */
export async function markCandidate(
  username: string,
  status: "verified" | "rejected" | "failed",
  error?: string,
): Promise<void> {
  await db
    .update(discoveryCandidates)
    .set({ status, processedAt: new Date(), error: error ?? null })
    .where(eq(discoveryCandidates.username, username));
}

export async function bumpSourceCrawled(sourceName: string, statsDelta: Record<string, number>) {
  await db.execute(sql`
    update sources
    set last_crawled_at = now(),
        stats = stats || ${JSON.stringify(statsDelta)}::jsonb
    where name = ${sourceName}
  `);
}

export { and, eq };
