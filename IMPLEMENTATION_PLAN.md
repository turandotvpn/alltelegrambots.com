# TBDE — План имплементации

## Phase 1 — Research ✅ (завершена)
- [x] SOURCE_RESEARCH.md: живые проверки каталогов, t.me-маркеров, sitemap'ов
- [x] ARCHITECTURE.md, DATA_MODEL.md

## Phase 2 — MVP (текущая)
1. Скелет проекта: TypeScript ESM, Drizzle, Docker Compose (postgres), .env.example
2. Схема БД + миграции (9 таблиц, индексы, FTS)
3. Extract: нормализация username, парсер t.me/@user/HTML/MD/JSON ссылок
4. Очередь: PostgreSQL-таблица задач + воркер с SKIP LOCKED, ретраи, backoff
5. Импортер BotoStore sitemap (26 файлов, ~26k URL карточек)
6. Импортер 50bots (категории → карточки → @username)
7. Импортер Telegramic (/bots/ HTML)
8. GitHub importer (с GITHUB_TOKEN: awesome-списки, JSON-датасеты)
9. Верификация Level 1 (t.me маркер «Start Bot») + Level 2 (MTProto GramJS при наличии credentials)
10. Дедупликация, bot_sources, история
11. Статистика + unit-тесты extractor'а и верификации (mock HTML)

## Phase 3 — Discovery Expansion
- tgdr.io / storebot.me JSON API probe; botsarchive.com; telegram-store.com
- Поисковый модуль (официальные API при наличии ключей)
- MTProto-краулер публичных каналов (seed: каталоги каналов из Phase 1) + snowball
- Recursive discovery (глубина ≤ 2, бюджет на job)

## Phase 4 — Classification
- LLM-провайдер (OpenAI-совместимый), иерархия категорий, батч-обработка, Unknown при недостатке данных

## Phase 5 — Dashboard + API
- Astro: Dashboard, Bots, Sources, Jobs, Analytics
- REST API: /api/bots, /api/bots/:username, /api/categories, /api/sources, /api/stats, /api/search

## Phase 6 — Continuous Discovery
- Cron-цикл: инкрементальный обход (BotoStore «Recently added», 50bots recently), перепроверка ботов старше 30 дней, backoff-повторы unknown

## Definition of Done (MVP)
- [x] docker compose поднимает БД (+ миграции + worker + web); локально проверено на реальном PostgreSQL 16 (порт 5437)
- [x] Импорт реального каталога: BotoStore, 132 sitemap-файла, 26 053 кандидата
- [x] Верификация реальных Telegram-аккаунтов (Level 1 t.me): 16 013 подтверждённых ботов, 10 040 отклонённых кандидатов
- [x] Встречная проверка верификации: 5 случайных ботов независимо подтверждены маркером «Start Bot»
- [x] Дедупликация: повторный импорт всех 132 файлов дал 0 новых кандидатов (26 053 → 26 053)
- [x] История источников сохраняется (bot_sources, 20 123+ связей бот↔источник↔URL)
- [x] Статистика обнаружения (CLI `npm run stats` + Dashboard + /api/stats)
- [x] Веб-интерфейс: Dashboard / Bots / Sources / Jobs (200 OK), REST API (/api/bots, /api/bots/:username, /api/stats и др.)
- [x] 18 unit-тестов проходят (extractor, username, t.me-парсер)
- [x] Импортеры 50bots / telegramic / botsarchive: полные прогоны выполнены (Phase 3)
- [x] Классификация: 6 834 бота распределены по 26 категориям, язык определён для всех подтверждённых
- [ ] Level-2 верификация (MTProto) для аккаунтов со статусом unknown — требует TELEGRAM_API_ID/API_HASH от пользователя

## Каталог как веб-сервис (16 ноя 2026)

Сервис онлайн-каталога развёрнут поверх discovery-базы:

| Компонент | Реализация |
|---|---|
| Авторизация | Telegram-only (auth.md): Login Widget (HMAC-SHA256) + Bot `/start` с одноразовым токеном (5 мин), сессии в БД, cookie httpOnly SameSite=Lax |
| Роли | admin (по `ADMIN_TELEGRAM_IDS`) + обычные пользователи |
| Добавление ботов | форма `/submit` → `bot_submissions` → модерация `/admin` (approve/reject) → одобренные проверяются worker'ом (`npm run process:approvals`) и попадают в каталог с провенансом `user-submission` |
| Выбор редакции | 14 ботов (список заказчика) помечены `is_editorial` + `editorial_position`, выводятся на главной первыми (`npm run seed:editorial`) |
| Страницы | `/` (пики + разделы + статистика), `/catalog` (поиск/категории/языки/пагинация), `/bot/<username>`, `/submit`, `/login`, `/admin` |
| API | `/api/me`, `/api/submissions`, `/api/submissions/mine`, `/api/admin/submissions/:id`, + публичные `/api/bots`, `/api/stats` |
| Docker | web (512m/0.5cpu), worker (512m/0.5cpu), bot (256m/0.3cpu), postgres (512m, только 127.0.0.1) — лимиты по docker-optimize.md |
| Проверено на живых сценариях | вход по токену ✓, повтор токена отклонён ✓, 401/403 без прав ✓, HMAC-подпись неверна → redirect с ошибкой ✓, невалидный username → 400 ✓, повторная модерация → 409 ✓ |

Для запуска веб-сервиса нужно от пользователя: `TELEGRAM_BOT_TOKEN` + `TELEGRAM_BOT_USERNAME` (через @BotFather), `BOT_SHARED_SECRET`, `ADMIN_TELEGRAM_IDS` (свой Telegram ID).

## Фактический результат Phase 3 (16 ноя 2026)

| Метрика | Phase 2 (BotoStore) | Phase 3 (4 источника) |
|---|---|---|
| Кандидатов всего | 26 053 | **29 704** (+3 651) |
| Подтверждённых ботов | 16 013 | **19 109** (+3 096) |
| Источников в реестре | 1 | **4** (botostore, 50bots, telegramic, botsarchive) |
| Классифицировано (категория) | — | 6 834 (35.8%), остальные честно Unknown |
| Определён язык | — | 19 109 (en 11 585 / ru 4 323 / ar 755 / прочие) |

Новые источники Phase 3 и их вклад:
- **50bots**: 2 284 уникальных бота (30 категорий, все карточки обработаны)
- **Telegramic**: 1 112 уникальных ботов (49 страниц листинга)
- **BotsArchive**: 3 088 уникальных ботов через JSON API (скан 8 000 ID)

Классификация: правило-ориентированная (26 категорий, мультиязычные ключевые слова, `src/core/classify/rules.ts`), без LLM; LLM-провайдер сможет уточнить/переопределить позже. Определение языка: скрипт + стоп-слова (ru/uk/en/ar/he/uz/zh/de/fr/es/pt/tr/id/bg).
