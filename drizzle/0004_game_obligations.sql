ALTER TYPE "public"."game_status" ADD VALUE 'settled';--> statement-breakpoint
ALTER TYPE "public"."operation_type" ADD VALUE 'game_cost_correction';--> statement-breakpoint
ALTER TYPE "public"."operation_type" ADD VALUE 'game_settlement';--> statement-breakpoint
ALTER TYPE "public"."operation_type" ADD VALUE 'game_settlement_reversal';--> statement-breakpoint
CREATE TABLE "obligation_entries" (
	"pool_id" uuid NOT NULL,
	"operation_id" uuid NOT NULL,
	"game_id" uuid NOT NULL,
	"amount_cents" bigint NOT NULL,
	CONSTRAINT "obligation_entries_pool_id_operation_id_game_id_pk" PRIMARY KEY("pool_id","operation_id","game_id"),
	CONSTRAINT "obligation_entries_nonzero" CHECK ("obligation_entries"."amount_cents" <> 0)
);
--> statement-breakpoint
ALTER TABLE "obligation_entries" ADD CONSTRAINT "obligation_entries_pool_id_pools_id_fk" FOREIGN KEY ("pool_id") REFERENCES "public"."pools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "obligation_entries" ADD CONSTRAINT "obligation_entries_pool_id_operation_id_financial_operations_pool_id_id_fk" FOREIGN KEY ("pool_id","operation_id") REFERENCES "public"."financial_operations"("pool_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "obligation_entries" ADD CONSTRAINT "obligation_entries_pool_id_game_id_games_pool_id_id_fk" FOREIGN KEY ("pool_id","game_id") REFERENCES "public"."games"("pool_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "obligation_entries_pool_id_game_id_index" ON "obligation_entries" USING btree ("pool_id","game_id");
--> statement-breakpoint
CREATE TRIGGER immutable_history BEFORE UPDATE OR DELETE OR TRUNCATE ON obligation_entries
  FOR EACH STATEMENT EXECUTE FUNCTION reject_history_change();
--> statement-breakpoint
CREATE OR REPLACE FUNCTION protect_game_snapshot() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.contribution_cents <> OLD.contribution_cents OR
     (OLD.status <> 'open' AND NOT (
       ((OLD.status::text = 'finalized' AND NEW.status::text = 'settled') OR
        (OLD.status::text = 'settled' AND NEW.status::text = 'finalized'))
       AND (to_jsonb(NEW) - 'status') = (to_jsonb(OLD) - 'status')
     )) THEN
    RAISE EXCEPTION 'game is immutable in this state' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END
$$;
