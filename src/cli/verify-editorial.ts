/** Verify the editorial picks list and record them into the DB. */
import { VerifyEngine } from "../core/verify/engine.js";
import { recordCandidate } from "../core/store.js";
import { pool } from "../core/db/index.js";

const EDITORIAL: Array<[string, string]> = [
  ["tuner_guitar_bot", "Free guitar tuner right in Telegram. Tune your guitar anytime, anywhere 🎸"],
  ["stopspamtg_bot", "StopSpamBot - AI-powered Telegram moderation bot. MVP version."],
  ["allfreetopbot", "Полезные Telegram-боты! Бесплатные и без всяких подписок!"],
  ["meeseeksmrbot", "Look at Me!"],
  ["duplicatoruserbot", "Мимик может притворится тем, кем вы пожелаете!"],
  ["vseserialirubot", "«Скинул рилс — получил фильм», «Не помнишь название? Пиши, что помнишь!»"],
  ["stopfakeparfumbot", "Умное приложение для проверки подлинности парфюмерии прямо в Telegram"],
  ["neplatimombot", ""],
  ["looklinksmombot", "Your links are dying. You just don't know it. Track, monitor, and control every link you drop across the internet."],
  ["ai_t3ma_bot", "Все модели в одном боте"],
  ["audio_t3ma_bot", "не забывай о своих книгах"],
  ["sync_t3ma_bot", "Помогает работать в команде да и в целом найти ее!"],
  ["ruicoinbot", ""],
  ["photomassbot", "Фотографируй еду до того, как она окажется внутри. Наш ИИ посчитает калории по одному кадру! 📸🍕"],
];

async function main() {
  const engine = new VerifyEngine();
  await engine.init();

  for (const [username, note] of EDITORIAL) {
    await recordCandidate({
      username,
      sourceName: "editorial",
      sourceUrl: "editorial-picks-2026-11",
      kind: "bot_candidate",
    });
    const res = await engine.verifyCandidate(username, null, "editorial-picks-2026-11");
    console.log(`@${username}: ${res.status}${res.via ? " via " + res.via : ""}${res.error ? " (" + res.error + ")" : ""} — note: ${note.slice(0, 40)}`);
  }
  await pool.end();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
