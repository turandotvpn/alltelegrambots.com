<p align="center">
  <img src="assets/banner.svg" alt="AllTelegramBots — Telegram Bot Discovery Engine" width="100%" />
</p>

<h1 align="center">🤖 AllTelegramBots</h1>

<p align="center">
  <strong>Каталог публичных Telegram-ботов, который строит сам себя.</strong><br/>
  Discovery-движок находит ботов в открытых источниках, проверяет их через MTProto и t.me,
  классифицирует и публикует в быстрый веб-каталог.
</p>

<p align="center">
  <a href="https://alltelegrambots.com">🌐 Сайт</a> ·
  <a href="#-как-это-работает">Как работает</a> ·
  <a href="#-быстрый-старт">Быстрый старт</a> ·
  <a href="#-деплой-на-vps">Деплой</a> ·
  <a href="#-документация">Docs</a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Node.js-%E2%89%A520-339933?style=for-the-badge&logo=node.js&logoColor=white" alt="Node.js >= 20" />
  <img src="https://img.shields.io/badge/TypeScript-5.x-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Astro-5.x-BC52EE?style=for-the-badge&logo=astro&logoColor=white" alt="Astro 5" />
  <img src="https://img.shields.io/badge/PostgreSQL-16-4169E1?style=for-the-badge&logo=postgresql&logoColor=white" alt="PostgreSQL 16" />
  <img src="https://img.shields.io/badge/Drizzle-ORM-C5F74F?style=for-the-badge&logo=drizzle&logoColor=black" alt="Drizzle ORM" />
  <img src="https://img.shields.io/badge/Docker-Compose-2496ED?style=for-the-badge&logo=docker&logoColor=white" alt="Docker Compose" />
  <img src="https://img.shields.io/badge/tests-Vitest%20%E2%9C%94-6E9F18?style=for-the-badge&logo=vitest&logoColor=white" alt="Vitest" />
</p>

---

## ✨ Что внутри

| | |
|---|---|
| 🔍 **Discovery из открытых источников** | BotoStore (sitemap ×132), 50bots, Telegramic, GitHub — единый интерфейс `DiscoverySource`, один упавший источник не ломает остальных |
| ✅ **Двухуровневая верификация** | Level 1 — парсер t.me без credentials; Level 2 — канонический `User.bot` через MTProto (GramJS) |
| 🧠 **Классификация** | Опциональная LLM-категоризация через OpenAI-совместимый API; без ключа — `Unknown`, ядро работает |
| 🔁 **Надёжная очередь** | PostgreSQL-backed (`SKIP LOCKED`), чекпоинты, экспоненциальный backoff, продолжение с места рестарта |
| 🕸 **Рекурсивный discovery** | Граф связей `bot_relations`: бот ↔ бот, канал, сайт, репозиторий — источники порождают источники |
| 🌐 **Каталог на Astro** | SSR-страницы + REST API, полнотекстовый поиск, фильтры по категориям и языкам |
| 💬 **Вход через Telegram** | Login Widget + бот выдаёт one-shot ссылку по `/start` — без паролей |
| 📥 **Модерация сообщества** | Форма `/submit` → очередь одобрений → публикация |

## 🏗 Как это работает

```mermaid
flowchart LR
    S["📂 Источники<br/>BotoStore · 50bots · Telegramic · GitHub"] --> E["🔎 extract<br/>t.me / @username / /bot/"]
    E --> C[("📋 discovery_candidates<br/>дедуп по username")]
    C --> V{"🧪 verify"}
    V -->|Level 1| T["t.me HTML<br/>маркер «Start Bot»"]
    V -->|Level 2| M["MTProto<br/>User.bot = true"]
    T --> B[("🤖 bots + bot_sources<br/>история происхождения")]
    M --> B
    B --> L{"🧠 classify<br/>LLM (опц.)"}
    L --> B
    B --> W["🌐 Astro UI<br/>каталог + REST API"]
```

> **Ключевой принцип:** записи никогда не удаляются по временной ошибке. Дубль из другого источника не создаёт второго бота — он добавляет строку в `bot_sources`, сохраняя происхождение.

## 🚀 Быстрый старт

```bash
# 1. Зависимости
npm install

# 2. PostgreSQL (docker compose поднимает БД на порту 5437)
docker compose up -d postgres

# 3. Конфигурация
cp .env.example .env
# при наличии: заполнить TELEGRAM_API_ID / TELEGRAM_API_HASH / TELEGRAM_SESSION
# (без них работает Level-1 верификация через t.me)

# 4. Миграции
npm run db:migrate

# 5. Поставить задания импорта в очередь и запустить воркер
npm run seed:jobs        # all | botostore | 50bots | telegramic | github
npm run worker

# 6. Статистика
npm run stats

# 7. Веб-интерфейс
npm run web              # → http://localhost:4321
```

<details>
<summary><b>🐳 Docker Compose целиком</b> (postgres + migrate + worker + web)</summary>

```bash
docker compose up -d --build
```

Для продакшена — `docker-compose.prod.yml`: ресурсы ограничены,
Postgres не торчит наружу, web доступен только на `127.0.0.1:3001`
(проксирование через nginx/HestiaCP).

</details>

<details>
<summary><b>🔑 Переменные окружения</b> — полный список в <code>.env.example</code></summary>

| Переменная | Назначение |
|---|---|
| `DATABASE_URL` | подключение к PostgreSQL |
| `TELEGRAM_API_ID` / `TELEGRAM_API_HASH` / `TELEGRAM_SESSION` | MTProto (Level-2 верификация) — опционально |
| `GITHUB_TOKEN` | повышает лимиты GitHub-поиска |
| `LLM_API_KEY` / `LLM_BASE_URL` / `LLM_MODEL` | классификация — опционально |
| `TELEGRAM_BOT_TOKEN` / `TELEGRAM_BOT_USERNAME` | бот каталога и Login Widget |
| `BOT_SHARED_SECRET` | общий секрет web ↔ бот |
| `ADMIN_TELEGRAM_IDS` | Telegram ID администраторов |
| `APP_URL` / `APP_DOMAIN` | публичный адрес каталога |

> ⚠️ Никогда не коммитьте реальные значения: `.env` и `.deploy.env` исключены в `.gitignore`.

</details>

## 🧩 Модули

| Путь | Назначение |
|---|---|
| `src/core/sources/` | адаптеры источников: BotoStore, 50bots, Telegramic, GitHub |
| `src/core/extract/` | извлечение кандидатов, нормализация username |
| `src/core/verify/` | t.me-парсер, GramJS-обёртка с FLOOD_WAIT, движок верификации |
| `src/core/classify/` | LLM-классификация (опционально) |
| `src/core/queue/` | PostgreSQL-очередь, ретраи, чекпоинты |
| `src/core/db/` | Drizzle-схема (9 таблиц), миграции |
| `src/bot/` | каталог-бот: one-shot логин по `/start` |
| `src/pages/` | Astro UI (каталог, сабмиты, админка) + REST API |

## 🚢 Деплой на VPS

```mermaid
flowchart LR
    U["🖥 deploy.sh<br/>rsync + scp .env"] -->|"ssh"| D["🐳 VPS · Docker Compose<br/>web :3001 · worker · bot · postgres"]
    D --> H["🧭 HestiaCP nginx<br/>TLS-терминация"]
    H --> I["🌍 Интернет"]
```

Секретные параметры подключения (адрес сервера, ssh-пользователи) хранятся
**локально** в `.deploy.env` — в репозиторий не попадают:

```bash
cp .deploy.env.example .deploy.env   # подставить свои user@host
./deploy.sh                          # полный деплой (сборка + запуск)
./deploy.sh --quick                  # rsync + up, без rebuild
./deploy.sh --check                  # только статус и health
```

## 🌐 REST API

```
GET /api/bots?q=&status=&category=&language=&page=&limit=&sort=&order=
GET /api/bots/:username      # включая список источников обнаружения
GET /api/categories
GET /api/sources
GET /api/stats
```

## 🧪 Тесты

```bash
npm test   # extractor, нормализация username, парсер t.me (18 тестов)
```

## 📚 Документация

<details>
<summary><b>Открыть список</b></summary>

| Документ | Содержание |
|---|---|
| [`SOURCE_RESEARCH.md`](SOURCE_RESEARCH.md) | исследование источников с живыми проверками |
| [`ARCHITECTURE.md`](ARCHITECTURE.md) | архитектура и ключевые решения |
| [`DATA_MODEL.md`](DATA_MODEL.md) | модель данных, дедупликация, ретеншн |
| [`IMPLEMENTATION_PLAN.md`](IMPLEMENTATION_PLAN.md) | фазы и Definition of Done |

</details>

## 🔒 Безопасность и этика

- MTProto-сессия живёт только в `TELEGRAM_SESSION` (env) и никогда не коммитится.
- Система **только читает публичные данные**: не пишет ботам, не вступает в группы, не сканирует приватные чаты.
- Уважает rate limits источников (`politeFetch` с per-host pacing) и `FLOOD_WAIT` Telegram.
- Чувствительные значения (токены, пароль БД, IP сервера) — только в игнорируемых `.env` / `.deploy.env`.

---

<p align="center">
  <sub>Сделано с 💜 и <code>SKIP LOCKED</code></sub>
</p>
