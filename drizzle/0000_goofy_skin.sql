CREATE TABLE "bot_categories" (
	"bot_id" bigint NOT NULL,
	"category" text NOT NULL,
	"confidence" double precision DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "bot_categories_bot_id_category_pk" PRIMARY KEY("bot_id","category")
);
--> statement-breakpoint
CREATE TABLE "bot_history" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"bot_id" bigint NOT NULL,
	"field" text NOT NULL,
	"old_value" text,
	"new_value" text,
	"changed_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "bot_relations" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"bot_id" bigint NOT NULL,
	"related_type" text NOT NULL,
	"related_value" text NOT NULL,
	"source_url" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "bot_sources" (
	"bot_id" bigint NOT NULL,
	"source_id" bigint NOT NULL,
	"source_url" text NOT NULL,
	"discovered_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "bot_sources_bot_id_source_id_source_url_pk" PRIMARY KEY("bot_id","source_id","source_url")
);
--> statement-breakpoint
CREATE TABLE "bots" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"telegram_id" bigint,
	"username" text NOT NULL,
	"name" text,
	"about" text,
	"description" text,
	"language" text,
	"category" text,
	"is_verified" boolean DEFAULT false NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"verification_status" text DEFAULT 'pending' NOT NULL,
	"first_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_checked_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "discovery_candidates" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"username" text NOT NULL,
	"source_id" bigint,
	"source_url" text,
	"status" text DEFAULT 'pending' NOT NULL,
	"attempts" bigint DEFAULT 0 NOT NULL,
	"error" text,
	"discovered_at" timestamp with time zone DEFAULT now() NOT NULL,
	"processed_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "discovery_jobs" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"source_id" bigint,
	"job_type" text NOT NULL,
	"payload" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"status" text DEFAULT 'queued' NOT NULL,
	"cursor" text,
	"attempts" bigint DEFAULT 0 NOT NULL,
	"max_attempts" bigint DEFAULT 3 NOT NULL,
	"priority" bigint DEFAULT 100 NOT NULL,
	"processed_count" bigint DEFAULT 0 NOT NULL,
	"error" text,
	"run_after" timestamp with time zone DEFAULT now() NOT NULL,
	"started_at" timestamp with time zone,
	"finished_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "sources" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"type" text NOT NULL,
	"url" text,
	"status" text DEFAULT 'active' NOT NULL,
	"stats" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"last_crawled_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tg_channels" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"username" text NOT NULL,
	"kind" text DEFAULT 'channel' NOT NULL,
	"source_id" bigint,
	"source_url" text,
	"crawled" boolean DEFAULT false NOT NULL,
	"discovered_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "bot_history_bot_idx" ON "bot_history" USING btree ("bot_id");--> statement-breakpoint
CREATE INDEX "bot_relations_bot_idx" ON "bot_relations" USING btree ("bot_id");--> statement-breakpoint
CREATE INDEX "bot_relations_value_idx" ON "bot_relations" USING btree ("related_type","related_value");--> statement-breakpoint
CREATE INDEX "bot_sources_source_idx" ON "bot_sources" USING btree ("source_id");--> statement-breakpoint
CREATE UNIQUE INDEX "bots_username_uq" ON "bots" USING btree ("username");--> statement-breakpoint
CREATE UNIQUE INDEX "bots_telegram_id_uq" ON "bots" USING btree ("telegram_id");--> statement-breakpoint
CREATE INDEX "bots_category_idx" ON "bots" USING btree ("category");--> statement-breakpoint
CREATE INDEX "bots_language_idx" ON "bots" USING btree ("language");--> statement-breakpoint
CREATE INDEX "bots_verification_status_idx" ON "bots" USING btree ("verification_status");--> statement-breakpoint
CREATE INDEX "bots_is_active_idx" ON "bots" USING btree ("is_active");--> statement-breakpoint
CREATE UNIQUE INDEX "discovery_candidates_username_uq" ON "discovery_candidates" USING btree ("username");--> statement-breakpoint
CREATE INDEX "discovery_candidates_status_idx" ON "discovery_candidates" USING btree ("status");--> statement-breakpoint
CREATE INDEX "discovery_jobs_pick_idx" ON "discovery_jobs" USING btree ("status","run_after","priority");--> statement-breakpoint
CREATE UNIQUE INDEX "sources_name_uq" ON "sources" USING btree ("name");--> statement-breakpoint
CREATE UNIQUE INDEX "tg_channels_username_uq" ON "tg_channels" USING btree ("username");