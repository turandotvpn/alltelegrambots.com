import { isValidUsername, normalizeUsername } from "./username.js";

export interface ExtractedCandidate {
  username: string; // normalized, lowercase
  kind: "bot_candidate" | "channel_seed";
}

const TME_URL = /^(?:https?:\/\/)?(?:t\.me|telegram\.me)\/([a-zA-Z0-9_]{4,64})\/?$/i;
const AT_MENTION = /@([a-zA-Z][a-zA-Z0-9_]{3,63})/g;

/**
 * Extract Telegram account references from arbitrary text (HTML, Markdown,
 * JSON, YAML — anything string-like). Returns:
 *  - bot_candidate: usernames ending in "bot" (pending verification)
 *  - channel_seed:  other usernames (channels/groups/users) for recursive discovery
 */
export function extractCandidates(text: string): ExtractedCandidate[] {
  const found = new Map<string, "bot_candidate" | "channel_seed">();

  const add = (raw: string) => {
    const norm = normalizeUsername(raw);
    if (!norm || norm.length < 4 || norm.length > 64) return;
    // Telegram reserved / system names are never bots
    if (["telegram", "telegrambot", "tdlibbot", "botfather", "stickers"].includes(norm)) return;
    const kind = isValidUsername(norm) ? "bot_candidate" : "channel_seed";
    // keep the strongest kind if seen twice
    const prev = found.get(norm);
    if (prev !== "bot_candidate") found.set(norm, kind);
  };

  // 1. t.me / telegram.me URLs
  const urlRe = /(?:https?:\/\/)?(?:t\.me|telegram\.me)\/([a-zA-Z0-9_]{4,64})/gi;
  let m: RegExpExecArray | null;
  while ((m = urlRe.exec(text)) !== null) add(m[1]!);

  // 2. directory card links: /c/<username> (BotoStore), /bot/<username> (Telegramic)
  const cardRe = /(?:^|["'\s(])\/(?:c|bot)\/([a-zA-Z][a-zA-Z0-9_]{3,63})\/?(?=["'\s).,<]|$)/g;
  while ((m = cardRe.exec(text)) !== null) add(m[1]!);

  // 3. @mentions
  AT_MENTION.lastIndex = 0;
  while ((m = AT_MENTION.exec(text)) !== null) add(m[1]!);

  return [...found].map(([username, kind]) => ({ username, kind }));
}

export { isValidUsername, normalizeUsername };
