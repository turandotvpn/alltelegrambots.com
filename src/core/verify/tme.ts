/**
 * Level 1 verification via the public t.me web page (no credentials needed).
 *
 * Verified markers (see SOURCE_RESEARCH.md §2.5):
 *  - bot page:  <a class="tgme_action_button_new shine" href="tg://resolve?domain=X">Start Bot</a>
 *  - channel:   tgme_page_extra contains "subscribers"
 *  - group:     tgme_page_extra contains "members"
 *  - absent:    "If you have <strong>Telegram</strong>, you can contact @X" WITHOUT an action button
 *
 * t.me always answers HTTP 200, so the status code carries no signal.
 */

export interface TmeProbe {
  exists: boolean;
  isBot: boolean;
  kind: "bot" | "channel" | "group" | "user" | "absent";
  name: string | null;
  description: string | null;
  // "confident" = definitive answer; "ambiguous" = page exists but no decisive marker
  confidence: "confident" | "ambiguous";
}

export function parseTmePage(html: string): TmeProbe {
  const hasActionButton = /tgme_action_button_new/.test(html);
  const actionMatch = html.match(/tgme_action_button_new[^>]*>([^<]*)</);
  const actionText = actionMatch?.[1]?.trim().toLowerCase() ?? "";

  const titleMatch = html.match(/tgme_page_title[^>]*>([\s\S]*?)<\/div>/);
  const name = titleMatch?.[1]?.replace(/<[^>]*>/g, "").trim() ?? null;

  const descMatch = html.match(/og:description" content="([^"]*)"/);
  const description = descMatch?.[1]?.replace(/&quot;/g, '"').replace(/&amp;/g, "&") ?? null;

  const extraMatch = html.match(/tgme_page_extra">([^<]*)</);
  const extra = extraMatch?.[1]?.trim().toLowerCase() ?? "";

  let kind: TmeProbe["kind"];
  let exists = true;

  // Placeholder icon on photo-less pages distinguishes real user pages:
  // "Send Message" + no photo => regular user (not a bot).
  const isUserIcon = /tgme_icon_user/.test(html);

  if (hasActionButton && actionText.includes("start bot")) {
    kind = "bot";
  } else if (extra.includes("subscribers")) {
    kind = "channel";
  } else if (extra.includes("members") || actionText.includes("join group")) {
    kind = "group";
  } else if (hasActionButton && (actionText.includes("send message") || isUserIcon)) {
    kind = "user";
  } else if (!hasActionButton && !name) {
    // classic "no such username" page: no title, no button
    exists = false;
    kind = "absent";
  } else {
    // page exists but no decisive marker (privacy-restricted accounts etc.)
    kind = "user";
  }

  return {
    exists,
    isBot: kind === "bot",
    kind,
    name,
    description,
    confidence: exists && (hasActionButton || extra) ? "confident" : "ambiguous",
  };
}

export async function probeTme(username: string, fetchImpl: typeof fetch = fetch): Promise<TmeProbe> {
  const res = await fetchImpl(`https://t.me/${encodeURIComponent(username)}`, {
    headers: { "user-agent": "Mozilla/5.0 (compatible; TBDE/0.1; bot discovery research)" },
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) {
    throw new Error(`t.me HTTP ${res.status} for @${username}`);
  }
  return parseTmePage(await res.text());
}
