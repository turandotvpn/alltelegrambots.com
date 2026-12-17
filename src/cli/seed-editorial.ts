/** Seed the editorial picks (verified) as featured entries. */
import { pool } from "../core/db/index.js";

const EDITORIAL: Array<{ username: string; note: string }> = [
  { username: "tuner_guitar_bot", note: "Free guitar tuner right in Telegram. Tune your guitar anytime, anywhere 🎸" },
  { username: "stopspamtg_bot", note: "StopSpamBot - AI-powered Telegram moderation bot. MVP version." },
  { username: "allfreetopbot", note: "Полезные Telegram-боты! Бесплатные и без всяких подписок!" },
  { username: "meeseeksmrbot", note: "Look at Me!" },
  { username: "duplicatoruserbot", note: "Мимик может притворится тем, кем вы пожелаете!" },
  { username: "vseserialirubot", note: "«Скинул рилс — получил фильм», «Не помнишь название? Пиши, что помнишь!»" },
  { username: "stopfakeparfumbot", note: "Умное приложение для проверки подлинности парфюмерии прямо в Telegram" },
  { username: "neplatimombot", note: "" },
  { username: "looklinksmombot", note: "Your links are dying. You just don't know it. Track, monitor, and control every link you drop across the internet." },
  { username: "ai_t3ma_bot", note: "Все модели в одном боте" },
  { username: "audio_t3ma_bot", note: "не забывай о своих книгах" },
  { username: "sync_t3ma_bot", note: "Помогает работать в команде да и в целом найти ее!" },
  { username: "ruicoinbot", note: "" },
  { username: "photomassbot", note: "Фотографируй еду до того, как она окажется внутри. Наш ИИ посчитает калории по одному кадру! 📸🍕" },
];

async function main() {
  let pos = 1;
  for (const e of EDITORIAL) {
    const r = await pool.query(
      `update bots set is_editorial = true, editorial_note = $2, editorial_position = $3
       where username = $1 and verification_status = 'bot'`,
      [e.username, e.note || null, pos++],
    );
    console.log(`@${e.username}: ${r.rowCount === 1 ? "featured" : "SKIPPED (not a verified bot)"}`);
  }
  await pool.end();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
