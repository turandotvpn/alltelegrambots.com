import {
  bigint,
  bigserial,
  boolean,
  doublePrecision,
  index,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

/**
 * verification_status values:
 *  pending    — discovered, not yet checked
 *  bot        — confirmed bot (MTProto User.bot=true, or t.me "Start Bot" marker)
 *  user       — exists but is a regular user/channel/group
 *  not_found  — confidently absent (not a transient error)
 *  inaccessible — permanently unreachable (exhausted retries)
 *  unknown    — transient failure; subject to re-check
 */
export const bots = pgTable(
  "bots",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    telegramId: bigint("telegram_id", { mode: "number" }),
    username: text("username").notNull(),
    name: text("name"),
    about: text("about"),
    description: text("description"),
    language: text("language"),
    category: text("category"),
    isVerified: boolean("is_verified").notNull().default(false),
    isActive: boolean("is_active").notNull().default(true),
    verificationStatus: text("verification_status").notNull().default("pending"),
    isEditorial: boolean("is_editorial").notNull().default(false),
    editorialNote: text("editorial_note"),
    editorialPosition: bigint("editorial_position", { mode: "number" }),
    firstSeenAt: timestamp("first_seen_at", { withTimezone: true }).notNull().defaultNow(),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).notNull().defaultNow(),
    lastCheckedAt: timestamp("last_checked_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("bots_username_uq").on(t.username),
    uniqueIndex("bots_telegram_id_uq").on(t.telegramId),
    index("bots_category_idx").on(t.category),
    index("bots_language_idx").on(t.language),
    index("bots_verification_status_idx").on(t.verificationStatus),
    index("bots_is_active_idx").on(t.isActive),
  ],
);

export const sources = pgTable(
  "sources",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    name: text("name").notNull(),
    type: text("type").notNull(), // directory | github | search | website | telegram_channel | dataset
    url: text("url"),
    status: text("status").notNull().default("active"),
    stats: jsonb("stats").$type<Record<string, number>>().notNull().default({}),
    lastCrawledAt: timestamp("last_crawled_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("sources_name_uq").on(t.name)],
);

export const botSources = pgTable(
  "bot_sources",
  {
    botId: bigint("bot_id", { mode: "number" }).notNull(),
    sourceId: bigint("source_id", { mode: "number" }).notNull(),
    sourceUrl: text("source_url").notNull(),
    discoveredAt: timestamp("discovered_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.botId, t.sourceId, t.sourceUrl] }),
    index("bot_sources_source_idx").on(t.sourceId),
  ],
);

export const botCategories = pgTable(
  "bot_categories",
  {
    botId: bigint("bot_id", { mode: "number" }).notNull(),
    category: text("category").notNull(),
    confidence: doublePrecision("confidence").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.botId, t.category] })],
);

export const botHistory = pgTable(
  "bot_history",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    botId: bigint("bot_id", { mode: "number" }).notNull(),
    field: text("field").notNull(),
    oldValue: text("old_value"),
    newValue: text("new_value"),
    changedAt: timestamp("changed_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("bot_history_bot_idx").on(t.botId)],
);

export const discoveryJobs = pgTable(
  "discovery_jobs",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    sourceId: bigint("source_id", { mode: "number" }),
    jobType: text("job_type").notNull(), // crawl_source | verify_candidate | verify_refresh | classify
    payload: jsonb("payload").$type<Record<string, unknown>>().notNull().default({}),
    status: text("status").notNull().default("queued"), // queued | running | done | failed | cancelled
    cursor: text("cursor"),
    attempts: bigint("attempts", { mode: "number" }).notNull().default(0),
    maxAttempts: bigint("max_attempts", { mode: "number" }).notNull().default(3),
    priority: bigint("priority", { mode: "number" }).notNull().default(100), // lower = sooner
    processedCount: bigint("processed_count", { mode: "number" }).notNull().default(0),
    error: text("error"),
    runAfter: timestamp("run_after", { withTimezone: true }).notNull().defaultNow(),
    startedAt: timestamp("started_at", { withTimezone: true }),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
  },
  (t) => [
    index("discovery_jobs_pick_idx").on(t.status, t.runAfter, t.priority),
  ],
);

export const discoveryCandidates = pgTable(
  "discovery_candidates",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    username: text("username").notNull(),
    sourceId: bigint("source_id", { mode: "number" }),
    sourceUrl: text("source_url"),
    status: text("status").notNull().default("pending"), // pending | processing | verified | rejected | failed
    attempts: bigint("attempts", { mode: "number" }).notNull().default(0),
    error: text("error"),
    discoveredAt: timestamp("discovered_at", { withTimezone: true }).notNull().defaultNow(),
    processedAt: timestamp("processed_at", { withTimezone: true }),
  },
  (t) => [
    uniqueIndex("discovery_candidates_username_uq").on(t.username),
    index("discovery_candidates_status_idx").on(t.status),
  ],
);

export const botRelations = pgTable(
  "bot_relations",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    botId: bigint("bot_id", { mode: "number" }).notNull(),
    relatedType: text("related_type").notNull(), // bot | channel | user | website | github_repo | renamed_from
    relatedValue: text("related_value").notNull(),
    sourceUrl: text("source_url"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("bot_relations_bot_idx").on(t.botId),
    index("bot_relations_value_idx").on(t.relatedType, t.relatedValue),
  ],
);

// Channels/groups discovered along the way — seed pool for the Phase 3 MTProto crawler
export const tgChannels = pgTable(
  "tg_channels",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    username: text("username").notNull(),
    kind: text("kind").notNull().default("channel"), // channel | group
    sourceId: bigint("source_id", { mode: "number" }),
    sourceUrl: text("source_url"),
    crawled: boolean("crawled").notNull().default(false),
    discoveredAt: timestamp("discovered_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("tg_channels_username_uq").on(t.username)],
);

// ── Catalog web service ────────────────────────────────────────────────

export const users = pgTable(
  "users",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    telegramId: text("telegram_id").notNull(),
    username: text("username"),
    firstName: text("first_name"),
    lastName: text("last_name"),
    photoUrl: text("photo_url"),
    isAdmin: boolean("is_admin").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("users_telegram_id_uq").on(t.telegramId)],
);

export const sessions = pgTable(
  "sessions",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    userId: bigint("user_id", { mode: "number" }).notNull(),
    tokenHash: text("token_hash").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  },
  (t) => [
    uniqueIndex("sessions_token_hash_uq").on(t.tokenHash),
    index("sessions_user_idx").on(t.userId),
  ],
);

// One-shot login tokens issued by the bot for the /start deep-link flow
export const loginTokens = pgTable(
  "login_tokens",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    tokenHash: text("token_hash").notNull(),
    telegramId: text("telegram_id").notNull(),
    username: text("username"),
    firstName: text("first_name"),
    lastName: text("last_name"),
    photoUrl: text("photo_url"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    usedAt: timestamp("used_at", { withTimezone: true }),
  },
  (t) => [uniqueIndex("login_tokens_token_hash_uq").on(t.tokenHash)],
);

// User-submitted bots, moderated by admin before publishing
export const botSubmissions = pgTable(
  "bot_submissions",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    userId: bigint("user_id", { mode: "number" }),
    username: text("username").notNull(),
    name: text("name"),
    description: text("description"),
    category: text("category"),
    status: text("status").notNull().default("pending"), // pending | approved | rejected
    adminNote: text("admin_note"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
  },
  (t) => [
    index("bot_submissions_status_idx").on(t.status),
    index("bot_submissions_user_idx").on(t.userId),
  ],
);
