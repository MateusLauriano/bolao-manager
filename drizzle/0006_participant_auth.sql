CREATE TABLE "participant_access_history" (
	"pool_id" uuid NOT NULL,
	"participant_id" uuid NOT NULL,
	"last_access_at" timestamp with time zone NOT NULL,
	CONSTRAINT "participant_access_history_pool_id_participant_id_pk" PRIMARY KEY("pool_id","participant_id")
);
--> statement-breakpoint
CREATE TABLE "participant_codes" (
	"pool_id" uuid NOT NULL,
	"participant_id" uuid NOT NULL,
	"digest" varchar(64) NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "participant_codes_pool_id_participant_id_pk" PRIMARY KEY("pool_id","participant_id"),
	CONSTRAINT "participant_codes_attempts_range" CHECK ("participant_codes"."attempts" between 0 and 5)
);
--> statement-breakpoint
CREATE TABLE "participant_rate_limits" (
	"key" varchar(64) PRIMARY KEY NOT NULL,
	"count" integer NOT NULL,
	"expires_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "participant_sessions" (
	"token_hash" varchar(64) PRIMARY KEY NOT NULL,
	"pool_id" uuid NOT NULL,
	"participant_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"revoked_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "participant_access_history" ADD CONSTRAINT "participant_access_history_participant_fk" FOREIGN KEY ("pool_id","participant_id") REFERENCES "public"."participants"("pool_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "participant_codes" ADD CONSTRAINT "participant_codes_participant_fk" FOREIGN KEY ("pool_id","participant_id") REFERENCES "public"."participants"("pool_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "participant_sessions" ADD CONSTRAINT "participant_sessions_participant_fk" FOREIGN KEY ("pool_id","participant_id") REFERENCES "public"."participants"("pool_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "participant_codes_expires_at_index" ON "participant_codes" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "participant_rate_limits_expires_at_index" ON "participant_rate_limits" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "participant_sessions_pool_id_participant_id_index" ON "participant_sessions" USING btree ("pool_id","participant_id");--> statement-breakpoint
CREATE INDEX "participant_sessions_expires_at_index" ON "participant_sessions" USING btree ("expires_at");