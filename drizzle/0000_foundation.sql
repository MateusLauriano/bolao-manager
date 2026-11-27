CREATE TYPE "public"."game_status" AS ENUM('open', 'finalized', 'cancelled');--> statement-breakpoint
CREATE TYPE "public"."operation_type" AS ENUM('opening', 'receipt', 'refund', 'positive_adjustment', 'negative_adjustment', 'bank_deposit', 'bank_withdrawal', 'collective_credit', 'collective_reversal', 'game_charge', 'game_finalize', 'game_cancel', 'individual_reversal', 'bank_reversal', 'game_cost_reversal');--> statement-breakpoint
CREATE TYPE "public"."participant_status" AS ENUM('active', 'inactive');--> statement-breakpoint
CREATE TABLE "administrators" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"login" varchar(100) NOT NULL,
	"password_hash" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "administrators_login_unique" UNIQUE("login")
);
--> statement-breakpoint
CREATE TABLE "audit_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"pool_id" uuid NOT NULL,
	"administrator_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"type" text NOT NULL,
	"entity" text NOT NULL,
	"entity_id" uuid,
	"description" text NOT NULL,
	"details" jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "bank_entries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"pool_id" uuid NOT NULL,
	"operation_id" uuid NOT NULL,
	"amount_cents" bigint NOT NULL,
	CONSTRAINT "bank_entries_pool_id_operation_id_unique" UNIQUE("pool_id","operation_id"),
	CONSTRAINT "bank_entries_nonzero" CHECK ("bank_entries"."amount_cents" <> 0)
);
--> statement-breakpoint
CREATE TABLE "collective_beneficiaries" (
	"pool_id" uuid NOT NULL,
	"operation_id" uuid NOT NULL,
	"participant_id" uuid NOT NULL,
	CONSTRAINT "collective_beneficiaries_pool_id_operation_id_participant_id_pk" PRIMARY KEY("pool_id","operation_id","participant_id")
);
--> statement-breakpoint
CREATE TABLE "game_participants" (
	"pool_id" uuid NOT NULL,
	"game_id" uuid NOT NULL,
	"participant_id" uuid NOT NULL,
	CONSTRAINT "game_participants_pool_id_game_id_participant_id_pk" PRIMARY KEY("pool_id","game_id","participant_id")
);
--> statement-breakpoint
CREATE TABLE "games" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"pool_id" uuid NOT NULL,
	"description" varchar(140) NOT NULL,
	"draw_on" date NOT NULL,
	"prize_cents" bigint NOT NULL,
	"contribution_cents" bigint NOT NULL,
	"status" "game_status" DEFAULT 'open' NOT NULL,
	"closed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "games_pool_id_id_unique" UNIQUE("pool_id","id"),
	CONSTRAINT "games_positive_amounts" CHECK ("games"."prize_cents" > 0 and "games"."contribution_cents" > 0),
	CONSTRAINT "games_description_length" CHECK (char_length(btrim("games"."description")) >= 2),
	CONSTRAINT "games_closed_state" CHECK (("games"."status" = 'open') = ("games"."closed_at" is null))
);
--> statement-breakpoint
CREATE TABLE "idempotency_keys" (
	"pool_id" uuid NOT NULL,
	"operation" varchar(100) NOT NULL,
	"key" varchar(128) NOT NULL,
	"request_hash" varchar(64) NOT NULL,
	"result" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "idempotency_keys_pool_id_operation_key_pk" PRIMARY KEY("pool_id","operation","key")
);
--> statement-breakpoint
CREATE TABLE "individual_entries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"pool_id" uuid NOT NULL,
	"operation_id" uuid NOT NULL,
	"participant_id" uuid NOT NULL,
	"amount_cents" bigint NOT NULL,
	CONSTRAINT "individual_entries_pool_id_operation_id_participant_id_unique" UNIQUE("pool_id","operation_id","participant_id"),
	CONSTRAINT "individual_entries_nonzero" CHECK ("individual_entries"."amount_cents" <> 0)
);
--> statement-breakpoint
CREATE TABLE "memberships" (
	"pool_id" uuid NOT NULL,
	"administrator_id" uuid NOT NULL,
	CONSTRAINT "memberships_pool_id_administrator_id_pk" PRIMARY KEY("pool_id","administrator_id")
);
--> statement-breakpoint
CREATE TABLE "financial_operations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"pool_id" uuid NOT NULL,
	"administrator_id" uuid NOT NULL,
	"game_id" uuid,
	"type" "operation_type" NOT NULL,
	"description" text NOT NULL,
	"effective_on" date NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "financial_operations_pool_id_id_unique" UNIQUE("pool_id","id"),
	CONSTRAINT "operations_description_required" CHECK (btrim("financial_operations"."description") <> ''),
	CONSTRAINT "operations_game_required" CHECK (("financial_operations"."type" in ('game_charge', 'game_finalize', 'game_cancel', 'game_cost_reversal')) = ("financial_operations"."game_id" is not null))
);
--> statement-breakpoint
CREATE TABLE "participants" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"pool_id" uuid NOT NULL,
	"name" varchar(100) NOT NULL,
	"normalized_name" text GENERATED ALWAYS AS (lower(btrim(regexp_replace(name, '[[:space:]]+', ' ', 'g')))) STORED,
	"phone" text,
	"email" text,
	"status" "participant_status" DEFAULT 'active' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "participants_pool_id_id_unique" UNIQUE("pool_id","id"),
	CONSTRAINT "participants_pool_id_normalized_name_unique" UNIQUE("pool_id","normalized_name"),
	CONSTRAINT "participants_name_length" CHECK (char_length("participants"."normalized_name") between 2 and 100)
);
--> statement-breakpoint
CREATE TABLE "pix_settings" (
	"pool_id" uuid PRIMARY KEY NOT NULL,
	"key" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "pools" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "reversals" (
	"pool_id" uuid NOT NULL,
	"operation_id" uuid NOT NULL,
	"original_operation_id" uuid NOT NULL,
	CONSTRAINT "reversals_pool_id_operation_id_pk" PRIMARY KEY("pool_id","operation_id"),
	CONSTRAINT "reversals_distinct_operations" CHECK ("reversals"."operation_id" <> "reversals"."original_operation_id")
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"token_hash" varchar(64) PRIMARY KEY NOT NULL,
	"pool_id" uuid NOT NULL,
	"administrator_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"revoked_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "audit_events" ADD CONSTRAINT "audit_events_pool_id_pools_id_fk" FOREIGN KEY ("pool_id") REFERENCES "public"."pools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_events" ADD CONSTRAINT "audit_events_administrator_id_administrators_id_fk" FOREIGN KEY ("administrator_id") REFERENCES "public"."administrators"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bank_entries" ADD CONSTRAINT "bank_entries_pool_id_pools_id_fk" FOREIGN KEY ("pool_id") REFERENCES "public"."pools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bank_entries" ADD CONSTRAINT "bank_entries_pool_id_operation_id_financial_operations_pool_id_id_fk" FOREIGN KEY ("pool_id","operation_id") REFERENCES "public"."financial_operations"("pool_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "collective_beneficiaries" ADD CONSTRAINT "collective_beneficiaries_pool_id_pools_id_fk" FOREIGN KEY ("pool_id") REFERENCES "public"."pools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "collective_beneficiaries" ADD CONSTRAINT "collective_beneficiaries_pool_id_operation_id_participant_id_individual_entries_pool_id_operation_id_participant_id_fk" FOREIGN KEY ("pool_id","operation_id","participant_id") REFERENCES "public"."individual_entries"("pool_id","operation_id","participant_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "game_participants" ADD CONSTRAINT "game_participants_pool_id_pools_id_fk" FOREIGN KEY ("pool_id") REFERENCES "public"."pools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "game_participants" ADD CONSTRAINT "game_participants_pool_id_game_id_games_pool_id_id_fk" FOREIGN KEY ("pool_id","game_id") REFERENCES "public"."games"("pool_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "game_participants" ADD CONSTRAINT "game_participants_pool_id_participant_id_participants_pool_id_id_fk" FOREIGN KEY ("pool_id","participant_id") REFERENCES "public"."participants"("pool_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "games" ADD CONSTRAINT "games_pool_id_pools_id_fk" FOREIGN KEY ("pool_id") REFERENCES "public"."pools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "idempotency_keys" ADD CONSTRAINT "idempotency_keys_pool_id_pools_id_fk" FOREIGN KEY ("pool_id") REFERENCES "public"."pools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "individual_entries" ADD CONSTRAINT "individual_entries_pool_id_pools_id_fk" FOREIGN KEY ("pool_id") REFERENCES "public"."pools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "individual_entries" ADD CONSTRAINT "individual_entries_pool_id_operation_id_financial_operations_pool_id_id_fk" FOREIGN KEY ("pool_id","operation_id") REFERENCES "public"."financial_operations"("pool_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "individual_entries" ADD CONSTRAINT "individual_entries_pool_id_participant_id_participants_pool_id_id_fk" FOREIGN KEY ("pool_id","participant_id") REFERENCES "public"."participants"("pool_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "memberships" ADD CONSTRAINT "memberships_pool_id_pools_id_fk" FOREIGN KEY ("pool_id") REFERENCES "public"."pools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "memberships" ADD CONSTRAINT "memberships_administrator_id_administrators_id_fk" FOREIGN KEY ("administrator_id") REFERENCES "public"."administrators"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "financial_operations" ADD CONSTRAINT "financial_operations_pool_id_pools_id_fk" FOREIGN KEY ("pool_id") REFERENCES "public"."pools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "financial_operations" ADD CONSTRAINT "financial_operations_administrator_id_administrators_id_fk" FOREIGN KEY ("administrator_id") REFERENCES "public"."administrators"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "financial_operations" ADD CONSTRAINT "financial_operations_pool_id_game_id_games_pool_id_id_fk" FOREIGN KEY ("pool_id","game_id") REFERENCES "public"."games"("pool_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "participants" ADD CONSTRAINT "participants_pool_id_pools_id_fk" FOREIGN KEY ("pool_id") REFERENCES "public"."pools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pix_settings" ADD CONSTRAINT "pix_settings_pool_id_pools_id_fk" FOREIGN KEY ("pool_id") REFERENCES "public"."pools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reversals" ADD CONSTRAINT "reversals_pool_id_pools_id_fk" FOREIGN KEY ("pool_id") REFERENCES "public"."pools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reversals" ADD CONSTRAINT "reversals_pool_id_operation_id_financial_operations_pool_id_id_fk" FOREIGN KEY ("pool_id","operation_id") REFERENCES "public"."financial_operations"("pool_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reversals" ADD CONSTRAINT "reversals_pool_id_original_operation_id_financial_operations_pool_id_id_fk" FOREIGN KEY ("pool_id","original_operation_id") REFERENCES "public"."financial_operations"("pool_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_pool_id_pools_id_fk" FOREIGN KEY ("pool_id") REFERENCES "public"."pools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_administrator_id_administrators_id_fk" FOREIGN KEY ("administrator_id") REFERENCES "public"."administrators"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_pool_id_administrator_id_memberships_pool_id_administrator_id_fk" FOREIGN KEY ("pool_id","administrator_id") REFERENCES "public"."memberships"("pool_id","administrator_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "audit_events_pool_id_created_at_id_index" ON "audit_events" USING btree ("pool_id","created_at","id");--> statement-breakpoint
CREATE INDEX "game_participants_pool_id_participant_id_index" ON "game_participants" USING btree ("pool_id","participant_id");--> statement-breakpoint
CREATE INDEX "games_pool_id_status_draw_on_index" ON "games" USING btree ("pool_id","status","draw_on");--> statement-breakpoint
CREATE INDEX "games_pool_id_created_at_index" ON "games" USING btree ("pool_id","created_at");--> statement-breakpoint
CREATE INDEX "games_pool_id_closed_at_index" ON "games" USING btree ("pool_id","closed_at");--> statement-breakpoint
CREATE INDEX "individual_entries_pool_id_participant_id_index" ON "individual_entries" USING btree ("pool_id","participant_id");--> statement-breakpoint
CREATE INDEX "memberships_administrator_id_index" ON "memberships" USING btree ("administrator_id");--> statement-breakpoint
CREATE INDEX "financial_operations_pool_id_effective_on_index" ON "financial_operations" USING btree ("pool_id","effective_on");--> statement-breakpoint
CREATE INDEX "financial_operations_pool_id_game_id_index" ON "financial_operations" USING btree ("pool_id","game_id");--> statement-breakpoint
CREATE INDEX "participants_pool_id_status_index" ON "participants" USING btree ("pool_id","status");--> statement-breakpoint
CREATE INDEX "reversals_pool_id_original_operation_id_index" ON "reversals" USING btree ("pool_id","original_operation_id");--> statement-breakpoint
CREATE INDEX "sessions_expires_at_index" ON "sessions" USING btree ("expires_at");