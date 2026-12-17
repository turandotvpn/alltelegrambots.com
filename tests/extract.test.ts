import { describe, it, expect } from "vitest";
import { extractCandidates } from "../src/core/extract/extract.js";
import { isValidUsername, normalizeUsername } from "../src/core/extract/username.js";

describe("normalizeUsername", () => {
  it("strips @ and lowercases", () => {
    expect(normalizeUsername("@SomeBot")).toBe("somebot");
  });
  it("strips URL path/query", () => {
    expect(normalizeUsername("Some_Bot?start=ref")).toBe("some_bot");
    expect(normalizeUsername("SomeBot/")).toBe("somebot");
  });
  it("rejects non-username chars", () => {
    expect(normalizeUsername("not a username!!")).toBeNull();
  });
});

describe("isValidUsername", () => {
  it("accepts bot-suffixed valid names", () => {
    expect(isValidUsername("skeddybot")).toBe(true);
    expect(isValidUsername("transcriber_bot")).toBe(true);
    expect(isValidUsername("hour_vpn_bot")).toBe(true);
  });
  it("is case-insensitive for bot suffix", () => {
    expect(isValidUsername("TgPencil_Bot")).toBe(true);
  });
  it("rejects non-bot usernames", () => {
    expect(isValidUsername("durov")).toBe(false);
    expect(isValidUsername("telegram")).toBe(false);
  });
  it("rejects invalid telegram usernames", () => {
    expect(isValidUsername("ab")).toBe(false); // too short
    expect(isValidUsername("1abcbot")).toBe(false); // starts with digit
    expect(isValidUsername("bad!namebot")).toBe(false);
  });
});

describe("extractCandidates", () => {
  it("extracts from t.me URLs", () => {
    const r = extractCandidates("Check https://t.me/skeddybot and t.me/transcriber_bot");
    const names = r.map((x) => x.username);
    expect(names).toContain("skeddybot");
    expect(names).toContain("transcriber_bot");
  });
  it("extracts @mentions", () => {
    const r = extractCandidates("Support: @imeibothelp News: @imeibotnews");
    const names = r.map((x) => x.username);
    expect(names).toContain("imeibothelp");
    expect(names).toContain("imeibotnews");
  });
  it("extracts from HTML with markup noise", () => {
    const r = extractCandidates('<a href="/c/livegrambot">Livegram</a> t.me/ctdwnbot?start=x');
    const names = r.map((x) => x.username);
    expect(names).toContain("livegrambot");
    expect(names).toContain("ctdwnbot");
  });
  it("classifies channels as seeds, not bot candidates", () => {
    const r = extractCandidates("t.me/durov t.me/skeddybot");
    const durov = r.find((x) => x.username === "durov");
    const skeddy = r.find((x) => x.username === "skeddybot");
    expect(durov?.kind).toBe("channel_seed");
    expect(skeddy?.kind).toBe("bot_candidate");
  });
  it("skips system accounts", () => {
    const r = extractCandidates("@botfather @stickers @somebot");
    const names = r.map((x) => x.username);
    expect(names).not.toContain("botfather");
    expect(names).not.toContain("stickers");
    expect(names).toContain("somebot");
  });
  it("deduplicates", () => {
    const r = extractCandidates("t.me/skeddybot and @skeddybot");
    expect(r.filter((x) => x.username === "skeddybot")).toHaveLength(1);
  });
  it("does not treat every 'bot'-containing word as a username", () => {
    const r = extractCandidates("this is a robot, robotics, and bot detection text");
    expect(r).toHaveLength(0);
  });
});
