/**
 * Telegram username rules (canonical, enforced by Telegram):
 * - 5-64 characters (bots: up to 32 for regular users, but bot usernames
 *   also fit the same alphabet)
 * - allowed: a-z, A-Z, 0-9, underscore
 * - cannot start with a digit, cannot end with underscore... (enforced by
 *   Telegram at registration, we only re-validate the alphabet/length here)
 * - bot usernames are case-insensitive; we normalize to lowercase.
 *
 * NOTE: a username merely containing "bot" is NOT proof of being a bot —
 * verification happens in the verify module, not here.
 */

const USERNAME_RE = /^[a-zA-Z][a-zA-Z0-9_]{3,63}$/;

export function isValidUsername(u: string): boolean {
  if (!u.endsWith("bot") && !u.endsWith("Bot") && !u.endsWith("BOT")) {
    // Candidate extraction is bot-oriented: we only queue usernames that end
    // with "bot" (case-insensitive) to keep the queue cheap. Non-bot usernames
    // (channels/users) are handled separately as channel seeds.
    return false;
  }
  return USERNAME_RE.test(u);
}

/** Lowercase, strip @ and URL parts. Returns null when clearly not a username. */
export function normalizeUsername(raw: string): string | null {
  let u = raw.trim();
  if (u.startsWith("@")) u = u.slice(1);
  u = u.split("?")[0]!.split("/")[0]!;
  u = u.toLowerCase();
  if (!/^[a-z0-9_]+$/.test(u)) return null;
  return u;
}
