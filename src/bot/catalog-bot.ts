/**
 * Catalog bot: /start issues a one-shot login link (auth.md §2).
 * Uses node-telegram-bot-api v1.x (Bot class, ctx-based events).
 * Requires TELEGRAM_BOT_TOKEN + BOT_SHARED_SECRET (same as web).
 */
import * as telegramPkg from "node-telegram-bot-api";
const { Bot } = telegramPkg as unknown as { Bot: new (token: string) => any };

const token = process.env.TELEGRAM_BOT_TOKEN;
const shared = process.env.BOT_SHARED_SECRET;
const apiUrl = process.env.APP_URL ?? "http://localhost:4321";

if (!token || !shared) {
  console.error("[bot] TELEGRAM_BOT_TOKEN and BOT_SHARED_SECRET are required");
  process.exit(1);
}

const bot = new Bot(token);

bot.on("message", async (ctx: any) => {
  const text = ctx?.message?.text ?? "";
  const from = ctx?.from ?? ctx?.message?.from;
  const chatId = ctx?.chat?.id ?? ctx?.message?.chat?.id;
  if (!from || !chatId) return;

  if (text.startsWith("/start")) {
    try {
      const res = await fetch(`${apiUrl}/api/auth/bot-login`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          token: shared,
          telegramId: String(from.id),
          username: from.username,
          firstName: from.first_name,
          lastName: from.last_name,
        }),
      });
      if (!res.ok) throw new Error(`bot-login HTTP ${res.status}`);
      const { loginToken } = (await res.json()) as { loginToken: string };
      const loginUrl = `${apiUrl}/login/callback?token=${loginToken}`;

      await bot.api.sendMessage(
        chatId,
        "👋 Добро пожаловать в каталог Telegram-ботов!\n\nНажмите кнопку ниже, чтобы войти на сайт (ссылка одноразовая, действует 5 минут).",
        {
          reply_markup: {
            inline_keyboard: [[{ text: "🤖 Открыть каталог", url: loginUrl }]],
          },
        },
      );
    } catch (err) {
      console.error("[bot] /start failed:", err);
      await bot.api.sendMessage(chatId, "Не удалось создать ссылку входа. Попробуйте позже.");
    }
  } else if (text.startsWith("/help")) {
    await bot.api.sendMessage(
      chatId,
      "Каталог Telegram-ботов:\n/start — войти на сайт\n/help — эта справка",
    );
  }
});

await bot.init();

// 409 Conflict возникает, если кто-то параллельно вызывает getUpdates (мониторинг, ручные curl).
// Падать из-за этого нельзя — глушим процессные крэши: ловим ошибку и продолжаем polling.
process.on("unhandledRejection", (err: unknown) => {
  const msg = err instanceof Error ? err.message : String(err);
  if (/409|Conflict/i.test(msg)) {
    console.warn("[bot] getUpdates conflict (another client polling) — retrying");
  } else {
    console.error("[bot] unhandled rejection:", msg);
  }
});

// 409 Conflict: кто-то параллельно дёргает getUpdates (мониторинг/ручные проверки).
// Не умираем — ждём и стартуем polling заново.
async function runPolling() {
  for (;;) {
    try {
      await bot.startPolling();
      console.log("[bot] polling started");
      break; // успешный выход из polling — обычное завершение
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (/409|Conflict/i.test(msg)) {
        console.warn("[bot] polling conflict, retry in 10s");
        await new Promise((r) => setTimeout(r, 10_000));
      } else {
        throw err;
      }
    }
  }
}

await runPolling();
