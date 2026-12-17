/**
 * Verify worker: pulls pending candidates and verifies them.
 * Level 1: t.me page (cheap, no credentials) — always.
 * Level 2: MTProto — when configured; its result is canonical.
 *
 * A transient failure never marks a bot as not_found; it stays "unknown"
 * and the candidate returns to the queue with backoff.
 */
import { db } from "../db/index.js";
import { discoveryCandidates } from "../db/schema.js";
import { eq } from "drizzle-orm";
import { probeTme } from "./tme.js";
import { Verifier } from "./verifier.js";
import { upsertBot, markCandidate, attachSourceToBot, ensureSource } from "../store.js";

const VERIFY_CONCURRENCY = Number(process.env.VERIFY_CONCURRENCY ?? "4");
const CRAWL_DELAY_MS = Number(process.env.CRAWL_DELAY_MS ?? "1000");

export class VerifyEngine {
  private verifier = new Verifier();
  private mtprotoReady = false;

  async init() {
    const apiId = Number(process.env.TELEGRAM_API_ID ?? "");
    const apiHash = process.env.TELEGRAM_API_HASH;
    if (apiId && apiHash) {
      try {
        this.mtprotoReady = await this.verifier.init({
          apiId,
          apiHash,
          session: process.env.TELEGRAM_SESSION || undefined,
        });
        console.log("[verify] MTProto enabled");
      } catch (err) {
        console.warn("[verify] MTProto init failed, falling back to t.me only:", err);
      }
    } else {
      console.log("[verify] no Telegram credentials — t.me Level-1 verification only");
    }
  }

  async verifyCandidate(username: string, sourceId?: number | null, sourceUrl?: string | null) {
    // Level 1: t.me
    let tme;
    try {
      tme = await probeTme(username);
    } catch (err) {
      // network/transient — leave candidate pending for retry
      const msg = err instanceof Error ? err.message : String(err);
      await db
        .update(discoveryCandidates)
        .set({ attempts: (await this.getAttempts(username)) + 1, error: msg })
        .where(eq(discoveryCandidates.username, username));
      return { status: "retry" as const, error: msg };
    }

    if (!tme.exists) {
      await upsertBot({
        username,
        verificationStatus: "not_found",
        isActive: false,
      });
      await markCandidate(username, "rejected", "t.me: page absent");
      return { status: "not_found" as const };
    }

    if (tme.isBot && tme.confidence === "confident") {
      const botId = await upsertBot({
        username,
        name: tme.name,
        description: tme.description,
        verificationStatus: "bot",
        isActive: true,
      });
      if (sourceId) await attachSourceToBot(username, sourceId, sourceUrl);
      await markCandidate(username, "verified");
      return { status: "bot" as const, botId, via: "t.me" };
    }

    // Not decisively a bot on t.me — try MTProto for the canonical answer
    if (this.mtprotoReady) {
      const outcome = await this.verifier.verify(username);
      if (outcome.status === "bot") {
        const botId = await upsertBot({
          username,
          telegramId: outcome.telegramId,
          name: outcome.name,
          about: outcome.about,
          description: tme.description,
          verificationStatus: "bot",
          isActive: true,
        });
        if (sourceId) await attachSourceToBot(username, sourceId, sourceUrl);
        await markCandidate(username, "verified");
        return { status: "bot" as const, botId, via: "mtproto" };
      }
      if (outcome.status === "not_found") {
        await upsertBot({ username, verificationStatus: "not_found", isActive: false });
        await markCandidate(username, "rejected", "mtproto: not found");
        return { status: "not_found" as const };
      }
      if (outcome.status === "user" || outcome.status === "channel" || outcome.status === "group") {
        await upsertBot({
          username,
          telegramId: outcome.telegramId,
          name: outcome.name,
          verificationStatus: outcome.status,
          isActive: true,
        });
        await markCandidate(username, "rejected", `not a bot: ${outcome.status}`);
        return { status: outcome.status as "user" | "channel" | "group" };
      }
      // unknown => fall through to retry
      await db
        .update(discoveryCandidates)
        .set({ attempts: (await this.getAttempts(username)) + 1, error: outcome.error ?? "unknown" })
        .where(eq(discoveryCandidates.username, username));
      return { status: "retry" as const, error: outcome.error };
    }

    // Page exists, but we cannot confirm bot-ness without MTProto.
    // Record what we know; do NOT loop forever on the same candidate:
    // if t.me showed no decisive marker after the first attempt, mark as
    // rejected-with-reason (requires MTProto Level 2 for re-evaluation).
    const knownKind = tme.kind === "channel" || tme.kind === "group" || tme.kind === "user";
    await upsertBot({
      username,
      name: tme.name,
      description: tme.description,
      verificationStatus: knownKind ? tme.kind : "unknown",
      isActive: true,
    });
    if (knownKind) {
      await markCandidate(username, "rejected", `not a bot: ${tme.kind}`);
    } else {
      await markCandidate(
        username,
        "rejected",
        "ambiguous t.me page (needs MTProto Level-2 to re-evaluate)",
      );
    }
    return { status: knownKind ? tme.kind : "ambiguous" };
  }

  private async getAttempts(username: string): Promise<number> {
    const [row] = await db
      .select({ attempts: discoveryCandidates.attempts })
      .from(discoveryCandidates)
      .where(eq(discoveryCandidates.username, username));
    return row?.attempts ?? 0;
  }

  /** Pull a batch of pending candidates and verify with bounded concurrency. */
  async processBatch(limit = 50): Promise<{ verified: number; rejected: number; retry: number }> {
    const batch = await db
      .select()
      .from(discoveryCandidates)
      .where(eq(discoveryCandidates.status, "pending"))
      .limit(limit);

    let verified = 0;
    let rejected = 0;
    let retry = 0;

    // simple bounded-concurrency pool
    const queue = [...batch];
    const workers = Array.from({ length: Math.min(VERIFY_CONCURRENCY, queue.length) }, async () => {
      for (;;) {
        const item = queue.shift();
        if (!item) return;
        // politeness delay towards t.me
        await new Promise((r) => setTimeout(r, CRAWL_DELAY_MS));
        try {
          const res = await this.verifyCandidate(item.username, item.sourceId, item.sourceUrl);
          if (res.status === "bot") verified++;
          else if (res.status === "retry") retry++;
          else rejected++;
        } catch (err) {
          retry++;
          console.error(`[verify] unexpected error for @${item.username}:`, err);
        }
      }
    });
    await Promise.all(workers);

    return { verified, rejected, retry };
  }
}

export { ensureSource };
