/**
 * Thin GramJS wrapper with rate-limit handling (FLOOD_WAIT) and reconnect.
 * Only public data reads: resolveUsername / getFullUser. No messaging.
 */
import { TelegramClient } from "telegram";
import { StringSession } from "telegram/sessions/index.js";

export interface ResolvedAccount {
  telegramId: number;
  isBot: boolean;
  kind: "bot" | "user" | "channel" | "group";
  name: string | null;
  about: string | null;
  username: string;
}

export class TelegramApi {
  private client: TelegramClient;
  private floodUntil = 0;

  constructor(opts: { apiId: number; apiHash: string; session?: string }) {
    this.client = new TelegramClient(
      new StringSession(opts.session ?? ""),
      opts.apiId,
      opts.apiHash,
      { connectionRetries: 5, requestRetries: 3 },
    );
  }

  async connect() {
    if (!this.client.connected) {
      await this.client.connect();
    }
  }

  async disconnect() {
    await this.client.disconnect();
  }

  private async floodGate() {
    const wait = this.floodUntil - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  }

  async resolveUsername(username: string): Promise<ResolvedAccount | null> {
    await this.connect();
    await this.floodGate();
    try {
      const result = await this.client.invoke({
        _: "contacts.resolveUsername",
        username,
      });
      const user = (result as { users?: unknown[] }).users?.[0] as
        | { id: number; bot?: boolean; firstName?: string; username?: string }
        | undefined;
      const chat = (result as { chats?: unknown[] }).chats?.[0] as
        | { id: number; title?: string; broadcast?: boolean; megagroup?: boolean }
        | undefined;

      if (user) {
        return {
          telegramId: Number(user.id),
          isBot: Boolean(user.bot),
          kind: user.bot ? "bot" : "user",
          name: user.firstName ?? null,
          about: null,
          username,
        };
      }
      if (chat) {
        return {
          telegramId: Number(chat.id),
          isBot: false,
          kind: chat.broadcast ? "channel" : "group",
          name: chat.title ?? null,
          about: null,
          username,
        };
      }
      return null;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      const flood = msg.match(/FLOOD_WAIT_(\d+)/);
      if (flood) {
        this.floodUntil = Date.now() + Math.min(Number(flood[1]) + 1, 3600) * 1000;
      }
      throw err;
    }
  }
}
