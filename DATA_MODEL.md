# TBDE — Модель данных

PostgreSQL, Drizzle ORM. Проектирование под миллионы строк: индексы на всех точках фильтрации, `BIGSERIAL`, нормализация связи «источник↔бот».

## Сущности

### bots — каноническая таблица ботов
- `telegram_id BIGINT UNIQUE` — канонический идентификатор (из MTProto). Может быть NULL, если проверка была только через t.me.
- `username TEXT UNIQUE` — нормализованный (lowercase), без `@`, валидный по правилам Telegram.
- `verification_status`: `pending` → `bot` / `user` / `channel` / `group` / `not_found` / `inaccessible` / `unknown`.
  - `bot` — подтверждено `User.bot=true` (MTProto) или маркер «Start Bot» на t.me (Level 1).
  - `not_found` — **только** после уверенного сигнала отсутствия, не после сетевой ошибки.
  - `unknown` — временная ошибка; подлежит повторной проверке.
- `first_seen_at` / `last_seen_at` — обнаружение; `last_checked_at` — последняя верификация.
- Индексы: username (unique), telegram_id (unique), category, language, verification_status, is_active, tsvector для полнотекстового поиска по name/about/description.

### sources — реестр источников
Один источник = один адаптер. `stats` (JSONB) — измеримая эффективность: processed/candidates/unique_verified/errors.

### bot_sources — происхождение (история источников)
PK (bot_id, source_id, source_url). При дедупликации записи НИКОГДА не удаляются: повторное обнаружение просто добавляет новую пару (source, url).

### discovery_candidates — очередь кандидатов до верификации
Уникальность username исключает повторную постановку. `status`: pending/processing/verified/rejected/failed. `attempts` + backoff.

### discovery_jobs — задания обхода с чекпоинтами
`cursor` — позиция продолжения после рестарта; `processed_count`; `error`.

### bot_categories — много-категорийность с confidence
### bot_history — аудит изменений полей (field, old→new)
### bot_relations — граф связей (bot↔bot, bot↔channel, bot↔website, bot↔repo)

## Отношения и дедупликация

```
candidate(username, source_url) ──verify──► bot(username UNIQUE)
                                   ▲                  ▲
                                   │                  │
                        discovery_candidates    bot_sources(bot_id, source_id, source_url)
```

- Кандидат из нескольких источников → один бот, несколько строк bot_sources.
- Смена username (реальный кейс: бот переименован) → старая запись получает `verification_status='not_found'` в истории; запись по новому username связывается через `bot_relations` (type=`renamed_from`), а не молча перезаписывается.
- Слияние дублей по telegram_id: если username создан раньше без telegram_id и MTProto вернул telegram_id, уже существующий у другого username — конфликт фиксируется в bot_history, приоритет у более ранней записи, дубль помечается `merged_into`.

## Полнотекстовый поиск

```sql
CREATE INDEX idx_bots_fts ON bots
  USING gin (to_tsvector('simple',
    coalesce(name,'') || ' ' || coalesce(about,'') || ' ' || coalesce(description,'')));
```

'simple' вместо 'english' — имена/описания ботов мультиязычны (подтверждено исследованием каталогов).

## Ретеншн и перепроверка

- Боты с `verification_status='bot'` перепроверяются раз в 30 дней (`last_checked_at` старше → в очередь verify).
- `unknown` перепроверяется через экспоненциальный backoff (1ч → 6ч → 24ч → 7д), максимум 10 попыток, затем `inaccessible`.
