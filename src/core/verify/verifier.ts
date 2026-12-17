/**
 * Level 2 (canonical) verification via MTProto — GramJS.
 * Optional: activated when TELEGRAM_API_ID/API_HASH are provided.
 * Confirms User.bot and fetches telegram_id / about / restrictions.
 */
import { TelegramApi } from "./telegram-api.js";

export interface VerifiedAccount {
  telegramId: number;
  isBot: boolean;
  kind: "bot" | "user" | "channel" | "group";
  name: string | null;
  about: string | null;
  username: string;
}

export interface VerifyOutcome {
  status: "bot" | "user" | "channel" | "group" | "not_found" | "inaccessible" | "unknown";
  telegramId?: number;
  name?: string | null;
  about?: string | null;
  error?: string;
}

export class Verifier {
  private api: TelegramApi | null = null;

  async init(opts: {
    apiId?: number;
    apiHash?: string;
    session?: string;
  }): Promise<boolean> {
    if (!opts.apiId || !opts.apiHash) return false;
    this.api = new TelegramApi(opts);
    await this.api.connect();
    return true;
  }

  /** Canonical verification. Transient errors => "unknown" (never not_found). */
  async verify(username: string): Promise<VerifyOutcome> {
    if (!this.api) return { status: "unknown", error: "mtproto-not-configured" };
    try {
      const acc = await this.api.resolveUsername(username);
      if (!acc) return { status: "not_found" };
      const status =
        acc.kind === "bot" ? "bot" : acc.kind === "user" ? "user" : acc.kind;
      return { status, telegramId: acc.telegramId, name: acc.name, about: acc.about };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      // FLOOD_WAIT and network issues are transient
      const transient = /FLOOD|TIMEOUT|ECONN|ETIMEDOUT|disconnect|429|5\d\d/i.test(msg);
      return { status: transient ? "unknown" : "unknown", error: msg };
    }
  }

  async disconnect() {
    await this.api?.disconnect();
  }
}
