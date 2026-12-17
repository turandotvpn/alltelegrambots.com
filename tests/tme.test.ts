import { describe, it, expect } from "vitest";
import { parseTmePage } from "../src/core/verify/tme.js";

// Fixtures mirror the real markers captured in SOURCE_RESEARCH.md §2.5
const botPage = `<!doctype html><html><head>
<meta property="og:title" content="Skeddy">
<meta property="og:description" content="Skeddy is a simple yet powerful reminder tool. https://skeddy.me/">
</head><body>
<div class="tgme_page_title">Skeddy</div>
<div class="tgme_page_extra">bot</div>
<div class="tgme_page_action">
  <a class="tgme_action_button_new shine" href="tg://resolve?domain=skeddybot">Start Bot</a>
</div>
</body></html>`;

const absentPage = `<!doctype html><html><head><title>Telegram Messenger</title></head><body>
<div class="tgme_page">If you have <strong>Telegram</strong>, you can contact <a class="tgme_username_link" href="tg://resolve?domain=skeddybot_zz9xq">@skeddybot_zz9xq</a> right away.</div>
</body></html>`;

const channelPage = `<!doctype html><html><head>
<meta property="og:title" content="Nice Bots">
</head><body>
<div class="tgme_page_title">Nice Bots</div>
<div class="tgme_page_extra">17 430 subscribers</div>
<div class="tgme_page_action"><a class="tgme_action_button_new shine" href="tg://resolve?domain=thenicebots">VIEW IN TELEGRAM</a></div>
</body></html>`;

const groupPage = `<!doctype html><html><body>
<div class="tgme_page_title">English Chat</div>
<div class="tgme_page_extra">1 254 members</div>
<div class="tgme_page_action"><a class="tgme_action_button_new shine" href="tg://resolve?domain=x">JOIN GROUP</a></div>
</body></html>`;

const userPage = `<!doctype html><html><head>
<meta property="og:title" content="Some User">
</head><body>
<div class="tgme_page_icon"><i class="tgme_icon_user"></i></div>
<div class="tgme_page_action"><a class="tgme_action_button_new" href="tg://resolve?domain=someuser">Send Message</a></div>
</body></html>`;

describe("parseTmePage", () => {
  it("detects a bot via Start Bot marker", () => {
    const p = parseTmePage(botPage);
    expect(p.exists).toBe(true);
    expect(p.isBot).toBe(true);
    expect(p.kind).toBe("bot");
    expect(p.confidence).toBe("confident");
    expect(p.name).toBe("Skeddy");
    expect(p.description).toContain("reminder tool");
  });

  it("detects absence (no title, no button)", () => {
    const p = parseTmePage(absentPage);
    expect(p.exists).toBe(false);
    expect(p.isBot).toBe(false);
    expect(p.kind).toBe("absent");
  });

  it("detects a channel", () => {
    const p = parseTmePage(channelPage);
    expect(p.exists).toBe(true);
    expect(p.isBot).toBe(false);
    expect(p.kind).toBe("channel");
  });

  it("detects a group", () => {
    const p = parseTmePage(groupPage);
    expect(p.exists).toBe(true);
    expect(p.isBot).toBe(false);
    expect(p.kind).toBe("group");
  });

  it("detects a regular user via Send Message + user icon (not a bot)", () => {
    const p = parseTmePage(userPage);
    expect(p.exists).toBe(true);
    expect(p.isBot).toBe(false);
    expect(p.kind).toBe("user");
    expect(p.confidence).toBe("confident");
  });
});
