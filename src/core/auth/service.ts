/**
 * Telegram auth service (pattern from auth.md):
 *  - Login Widget: HMAC-SHA256 verification of callback data
 *  - Bot /start flow: one-shot LoginToken (5 min TTL)
 *  - Sessions: random token, sha256 hash stored in DB, httpOnly cookie
 * No passwords, no email — Telegram only.
 */
import { createHmac, randomBytes, createHash } from "node:crypto";
import { db } from "../db/index.js";
import { users, sessions, loginTokens } from "../db/schema.js";
import { and, eq, gt, isNull, sql } from "drizzle-orm";

const SESSION_TTL_DAYS = 30;
const LOGIN_TOKEN_TTL_MIN = 5;

export interface TgUserData {
  telegramId: string;
  username?: string;
  firstName?: string;
  lastName?: string;
  photoUrl?: string;
}

function adminIds(): Set<string> {
  return new Set(
    (process.env.ADMIN_TELEGRAM_IDS ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean),
  );
}

/** Verify Telegram Login Widget data (HMAC-SHA256, per auth.md §1.2). */
export function verifyWidgetData(data: Record<string, string>): boolean {
  const { hash, ...rest } = data;
  if (!hash) return false;
  const botToken = process.env.TELEGRAM_BOT_TOKEN;
  if (!botToken) return false;

  // auth_date freshness: reject older than 1 day (replay protection)
  const authDate = Number(data.auth_date ?? 0);
  if (!authDate || Date.now() / 1000 - authDate > 86_400) return false;

  const secretKey = createHmac("sha256", "WebAppData").update(botToken).digest();
  const checkString = Object.keys(rest)
    .sort()
    .map((k) => `${k}=${rest[k]}`)
    .join("\n");
  const computed = createHmac("sha256", secretKey).update(checkString).digest("hex");
  return computed === hash;
}

export async function upsertUser(data: TgUserData) {
  const isAdmin = adminIds().has(data.telegramId);
  const [row] = await db
    .insert(users)
    .values({
      telegramId: data.telegramId,
      username: data.username ?? null,
      firstName: data.firstName ?? null,
      lastName: data.lastName ?? null,
      photoUrl: data.photoUrl ?? null,
      isAdmin,
    })
    .onConflictDoUpdate({
      target: users.telegramId,
      set: {
        username: data.username ?? null,
        firstName: data.firstName ?? null,
        lastName: data.lastName ?? null,
        photoUrl: data.photoUrl ?? null,
        isAdmin,
        updatedAt: new Date(),
      },
    })
    .returning();
  return row!;
}

function sha256(v: string): string {
  return createHash("sha256").update(v).digest("hex");
}

export async function createSession(userId: number): Promise<string> {
  const token = randomBytes(32).toString("hex");
  await db.insert(sessions).values({
    userId,
    tokenHash: sha256(token),
    expiresAt: new Date(Date.now() + SESSION_TTL_DAYS * 86_400_000),
  });
  return token;
}

export async function userFromSessionToken(token: string | undefined | null) {
  if (!token) return null;
  const rows = await db
    .select({ user: users, expiresAt: sessions.expiresAt })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(and(eq(sessions.tokenHash, sha256(token)), gt(sessions.expiresAt, new Date())))
    .limit(1);
  return rows[0]?.user ?? null;
}

export async function destroySession(token: string) {
  await db.delete(sessions).where(eq(sessions.tokenHash, sha256(token)));
}

/** Issue a one-shot login token for the bot /start flow. */
export async function issueLoginToken(data: TgUserData): Promise<string> {
  const token = "llt_" + randomBytes(24).toString("hex");
  await db.insert(loginTokens).values({
    tokenHash: sha256(token),
    telegramId: data.telegramId,
    username: data.username ?? null,
    firstName: data.firstName ?? null,
    lastName: data.lastName ?? null,
    photoUrl: data.photoUrl ?? null,
    expiresAt: new Date(Date.now() + LOGIN_TOKEN_TTL_MIN * 60_000),
  });
  return token;
}

/** Exchange a login token for a session; single use, TTL-checked. */
export async function consumeLoginToken(
  token: string,
): Promise<{ user: typeof users.$inferSelect; sessionToken: string } | null> {
  const rows = await db
    .select()
    .from(loginTokens)
    .where(
      and(
        eq(loginTokens.tokenHash, sha256(token)),
        isNull(loginTokens.usedAt),
        gt(loginTokens.expiresAt, new Date()),
      ),
    )
    .limit(1);
  const lt = rows[0];
  if (!lt) return null;

  await db.update(loginTokens).set({ usedAt: new Date() }).where(eq(loginTokens.id, lt.id));
  const user = await upsertUser({
    telegramId: lt.telegramId,
    username: lt.username ?? undefined,
    firstName: lt.firstName ?? undefined,
    lastName: lt.lastName ?? undefined,
    photoUrl: lt.photoUrl ?? undefined,
  });
  const sessionToken = await createSession(user.id);
  return { user, sessionToken };
}

export const SESSION_COOKIE = "tbde_session";

/** Read the session token from an Astro request (cookie header). */
export function tokenFromCookies(cookieHeader: string | null): string | null {
  if (!cookieHeader) return null;
  const m = cookieHeader.match(new RegExp(`${SESSION_COOKIE}=([a-f0-9]+)`));
  return m?.[1] ?? null;
}

export { sql };
