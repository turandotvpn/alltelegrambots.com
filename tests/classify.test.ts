import { describe, it, expect } from "vitest";
import { classifyText, detectLanguage } from "../src/core/classify/rules.js";

describe("classifyText", () => {
  it("classifies VPN bots (ru)", () => {
    const r = classifyText("Hour VPN", "Welcome to the Hour VPN service. Мы блокируем торренты");
    expect(r?.category).toBe("VPN & Proxy");
    expect(r!.confidence).toBeGreaterThanOrEqual(0.4);
  });
  it("classifies download bots", () => {
    const r = classifyText("Скачать видео", "Бот-скачивалка видео TikTok и YouTube в MP3");
    expect(r?.category).toBe("Download");
  });
  it("classifies AI bots", () => {
    const r = classifyText("GPT Helper", "ChatGPT в твоём Telegram, нейросеть отвечает");
    expect(r?.category).toBe("AI");
  });
  it("classifies music bots", () => {
    const r = classifyText("VK Music Bot", "Listen to and download any music!");
    expect(r?.category).toBe("Music");
  });
  it("returns null with no evidence", () => {
    expect(classifyText("SuperBot", "Just a bot")).toBeNull();
  });
  it("returns null on empty input", () => {
    expect(classifyText(null, null)).toBeNull();
  });
});

describe("detectLanguage", () => {
  it("detects Russian", () => {
    expect(detectLanguage("Бот для скачивания видео")).toBe("ru");
  });
  it("detects Ukrainian by iїєґ", () => {
    expect(detectLanguage("Цей бот для завантаження відео")).toBe("uk");
  });
  it("detects English", () => {
    expect(detectLanguage("A simple bot for your reminders")).toBe("en");
  });
  it("detects Hebrew script", () => {
    expect(detectLanguage("בקשות סרטים וסדרות מיידי")).toBe("he");
  });
  it("detects Uzbek markers", () => {
    expect(detectLanguage("Link yuboring — videoni yuklab oling")).toBe("uz");
  });
  it("falls back to en on latin without stopword match", () => {
    expect(detectLanguage("Skeddy reminder tool")).toBe("en");
  });
});
