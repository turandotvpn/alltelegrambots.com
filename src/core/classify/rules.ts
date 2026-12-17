/**
 * Rule-based classifier: assigns category/language from the bot's own
 * description (captured from t.me during verification) using weighted
 * keyword matching. No LLM needed; LLM classification can override later.
 *
 * Design constraints:
 * - confidence reflects evidence strength (0.3-0.9); low-evidence => Unknown
 * - multilingual keywords (en/ru) since descriptions are mixed-language
 * - only verified bots are classified
 */
import { db } from "../db/index.js";
import { bots, botCategories } from "../db/schema.js";
import { eq, and, isNotNull, or } from "drizzle-orm";

interface Rule {
  category: string;
  keywords: Array<[string, number]>; // [keyword, weight]
}

// Weights: strong signals (product nouns) > weak signals (generic verbs)
const RULES: Rule[] = [
  {
    category: "AI",
    keywords: [
      ["gpt", 3], ["chatgpt", 3], ["нейросет", 3], ["нейро", 2], [" ai ", 2],
      ["искусственн", 2], ["artificial intelligence", 3], ["stable diffusion", 3],
      ["midjourney", 3], ["image generation", 2], ["генерация изображен", 3],
      ["генерирует изображени", 3], ["text-to-image", 3], ["llm", 3], [" нейронк", 2],
    ],
  },
  {
    category: "Crypto",
    keywords: [
      ["crypto", 3], ["криптовалют", 3], ["bitcoin", 2], ["btc", 2], ["wallet", 2],
      ["кошелек", 3], ["ton", 1], ["nft", 2], ["token", 2], ["токен", 2],
      ["мининг", 2], ["майнинг", 3], ["airdrop", 3], ["blockchain", 3], ["стейкинг", 3],
    ],
  },
  {
    category: "Trading",
    keywords: [
      ["trading", 3], ["трейдинг", 3], ["сигнал", 3], ["forex", 3], ["бирж", 2],
      ["курс валют", 3], ["exchange rate", 2], ["котировк", 3], ["portfel", 1],
      ["инвестиц", 3],
    ],
  },
  {
    category: "VPN & Proxy",
    keywords: [
      ["vpn", 3], ["впн", 3], ["proxy", 2], ["прокси", 3], ["vless", 3], ["wireguard", 3],
      ["shadowsocks", 3], ["обход блокировок", 3],
    ],
  },
  {
    category: "Download",
    keywords: [
      ["скачива", 3], ["download", 2], ["downloader", 3], ["загруз", 2],
      ["tiktok", 2], ["youtube", 1], ["mp3", 2], ["mp4", 2], ["savefrom", 3],
      ["yt-dlp", 3], ["сохран", 1],
    ],
  },
  {
    category: "Music",
    keywords: [
      ["музык", 3], ["music", 3], ["песн", 2], ["song", 2], ["трек", 3], ["track", 1],
      ["плейлист", 3], ["playlist", 2], ["аудио", 1],
    ],
  },
  {
    category: "Movies",
    keywords: [
      ["фильм", 3], ["кино", 3], ["movie", 3], ["сериал", 3], ["series", 2],
      ["cinema", 2], ["смотреть онлайн", 3], ["kino", 2],
    ],
  },
  {
    category: "Books",
    keywords: [
      ["книг", 3], ["book", 3], ["библиотек", 2], ["аудиокниг", 3], ["read", 1],
      ["litres", 2], ["фантастика", 2],
    ],
  },
  {
    category: "Reminders & Tasks",
    keywords: [
      ["напоминани", 3], ["reminder", 3], ["задач", 2], ["todo", 3], ["to-do", 3],
      ["task", 2], ["список дел", 3], ["планиров", 2], ["planner", 2],
    ],
  },
  {
    category: "Notes",
    keywords: [
      ["заметк", 3], ["note", 2], ["notes", 3], ["сохраняй", 1], ["запис", 1],
    ],
  },
  {
    category: "Group Admin",
    keywords: [
      ["администратор", 2], ["капча", 3], ["captcha", 3], ["moderat", 3], ["модерац", 3],
      ["antispam", 3], ["анти-спам", 3], ["спам", 2], ["защита групп", 3],
      ["new member", 2], ["участник", 1], ["ban", 1], ["ro-bot защиты", 2],
    ],
  },
  {
    category: "Polls & Voting",
    keywords: [
      ["голосован", 3], ["опрос", 3], ["poll", 3], ["vote", 3], ["викторин", 3], ["quiz", 3],
    ],
  },
  {
    category: "Weather",
    keywords: [
      ["погод", 3], ["weather", 3], ["forecast", 2], ["температур", 2],
    ],
  },
  {
    category: "Translation",
    keywords: [
      ["перевод", 3], ["translat", 3], ["язык перевод", 2], ["interpreter", 2],
    ],
  },
  {
    category: "Stickers",
    keywords: [
      ["стикер", 3], ["sticker", 3], ["стикерпак", 3],
    ],
  },
  {
    category: "Files & Storage",
    keywords: [
      ["файл", 2], ["file", 1], ["конверт", 2], ["convert", 2], ["zip", 2],
      ["cloud storage", 2], ["загрузить файл", 2], ["googledrive", 2], ["mega.nz", 3],
    ],
  },
  {
    category: "Shopping",
    keywords: [
      ["магазин", 2], ["shop", 2], ["магазин ", 2], ["заказ", 2], ["купить", 2],
      ["price track", 3], ["цена", 1], ["маркетплейс", 3], ["ozon", 2], ["wildberries", 2],
      ["алиэкспресс", 3],
    ],
  },
  {
    category: "Payments",
    keywords: [
      ["оплат", 2], ["платеж", 3], ["payment", 3], ["invoice", 3], ["счет", 1],
      ["звёзды", 1], ["stars", 1], ["тариф", 1], ["подписк", 1],
    ],
  },
  {
    category: "Education",
    keywords: [
      ["обучени", 3], ["курс", 2], ["учеб", 2], ["english учи", 3], ["учим язык", 3],
      ["изучение языка", 3], ["flashcard", 3], ["словар", 2], ["dictionary", 2],
      ["экзамен", 2], ["exam", 2],
    ],
  },
  {
    category: "News",
    keywords: [
      ["новост", 3], ["news", 3], ["дайджест", 3], ["лента", 2], ["rss", 3],
      ["подписк на канал", 1],
    ],
  },
  {
    category: "Games",
    keywords: [
      ["игра", 3], ["game", 2], ["играть", 2], ["казино", 3], ["lottery", 2],
      ["рулетк", 2], ["шахмат", 3], ["chess", 3], ["викторина-игра", 2], ["play", 1],
    ],
  },
  {
    category: "Dating & Social",
    keywords: [
      ["знакомств", 3], ["dating", 3], ["чат-рулетка", 3], ["random chat", 3],
      ["анонимный чат", 3], ["собеседник", 3],
    ],
  },
  {
    category: "Anonymous & Privacy",
    keywords: [
      ["анонимн", 2], ["anonymous", 2], ["приватн", 2],
    ],
  },
  {
    category: "Search",
    keywords: [
      ["поиск", 2], ["search", 2], ["найд", 1], ["искать", 2],
    ],
  },
  {
    category: "ID & Info",
    keywords: [
      ["узнать id", 3], ["my id", 2], ["информаци о пользовател", 3],
      ["check user", 2], ["whois", 3],
    ],
  },
  {
    category: "Health",
    keywords: [
      ["здоров", 3], ["health", 2], ["медиц", 3], ["аптек", 2], ["врач", 2],
    ],
  },
  {
    category: "Job",
    keywords: [
      ["ваканс", 3], ["работа", 2], ["job", 2], ["резюме", 3], ["hr", 1],
    ],
  },
];

// language detection: script-based + stopwords
export function detectLanguage(text: string): string | null {
  if (!text) return null;
  const lower = text.toLowerCase();
  if (/[а-яё]/.test(lower)) {
    // Cyrillic present — but Ukrainian/Bulgarian share the script; use tells
    if (/[іїєґ]/.test(lower)) return "uk";
    return "ru";
  }
  if (/[\u4e00-\u9fff]/.test(text)) return "zh";
  if (/[\u0400-\u04FF]/.test(text)) return "bg";
  if (/[\u0590-\u05FF]/.test(text)) return "he";
  if (/[\u0600-\u06FF]/.test(text)) return "ar";
  if (/\b(the|and|for|with|your|bot)\b/.test(lower)) return "en";
  if (/\b(el|la|los|para|con|bot)\b/.test(lower)) return "es";
  if (/\b(der|die|und|für|mit)\b/.test(lower)) return "de";
  if (/\b(le|la|les|pour|avec)\b/.test(lower)) return "fr";
  if (/\b(ve|bir|için|ile)\b/.test(lower)) return "tr";
  if (/\b(dan|untuk|yang)\b/.test(lower)) return "id";
  if (/\b(yuboring|videoni|musiqani)\b/.test(lower)) return "uz";
  if (/\b(pt-br|português)\b/.test(lower) || /\b(você|para|não)\b/.test(lower)) return "pt";
  return "en";
}

export interface ClassificationResult {
  botId: number;
  username: string;
  category: string | null;
  subcategoryConfidence: number;
  language: string | null;
}

/** Classify one bot by its description/name. Returns null if no evidence. */
export function classifyText(name: string | null, description: string | null): {
  category: string; confidence: number;
} | null {
  const text = `${name ?? ""} ${description ?? ""}`.toLowerCase();
  if (text.trim().length < 3) return null;

  let best: { category: string; score: number } | null = null;
  for (const rule of RULES) {
    let score = 0;
    for (const [kw, w] of rule.keywords) {
      if (text.includes(kw.toLowerCase())) score += w;
    }
    if (score > 0 && (!best || score > best.score)) {
      best = { category: rule.category, score };
    }
  }
  if (!best) return null;
  // normalize: 3+ weight points = strong evidence
  const confidence = Math.min(0.9, 0.4 + best.score * 0.1);
  return { category: best.category, confidence };
}

/** Batch-classify verified bots that have no category yet. */
export async function classifyBatch(limit = 500): Promise<ClassificationResult[]> {
  const rows = await db
    .select({
      id: bots.id,
      username: bots.username,
      name: bots.name,
      description: bots.description,
      about: bots.about,
    })
    .from(bots)
    .where(
      and(
        eq(bots.verificationStatus, "bot"),
        or(isNotNull(bots.description), isNotNull(bots.about), isNotNull(bots.name)),
      ),
    )
    .limit(limit);

  const results: ClassificationResult[] = [];
  for (const r of rows) {
    const text = `${r.name ?? ""} ${r.description ?? ""} ${r.about ?? ""}`;
    const lang = detectLanguage(text);

    if (lang) {
      await db.update(bots).set({ language: lang, updatedAt: new Date() }).where(eq(bots.id, r.id));
    }

    const cls = classifyText(r.name, `${r.description ?? ""} ${r.about ?? ""}`);
    if (cls) {
      await db.update(bots).set({ category: cls.category, updatedAt: new Date() }).where(eq(bots.id, r.id));
      await db
        .insert(botCategories)
        .values({ botId: r.id, category: cls.category, confidence: cls.confidence })
        .onConflictDoNothing();
      results.push({
        botId: r.id,
        username: r.username,
        category: cls.category,
        subcategoryConfidence: cls.confidence,
        language: lang,
      });
    } else {
      // no keyword evidence — keep Unknown rather than inventing a category
      await db.update(bots).set({ category: "Unknown", updatedAt: new Date() }).where(eq(bots.id, r.id));
      results.push({
        botId: r.id,
        username: r.username,
        category: "Unknown",
        subcategoryConfidence: 0,
        language: lang,
      });
    }
  }
  return results;
}
