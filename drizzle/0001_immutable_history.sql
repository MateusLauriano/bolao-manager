CREATE FUNCTION reject_history_change() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'history is immutable' USING ERRCODE = '23514';
END
$$;
--> statement-breakpoint
DO $$
DECLARE
  history_table text;
BEGIN
  FOREACH history_table IN ARRAY ARRAY[
    'financial_operations', 'individual_entries', 'bank_entries',
    'game_participants', 'collective_beneficiaries', 'reversals',
    'audit_events', 'idempotency_keys'
  ] LOOP
    EXECUTE format(
      'CREATE TRIGGER immutable_history BEFORE UPDATE OR DELETE OR TRUNCATE ON %I
       FOR EACH STATEMENT EXECUTE FUNCTION reject_history_change()', history_table
    );
  END LOOP;
END
$$;
--> statement-breakpoint
ALTER TABLE financial_operations ADD CONSTRAINT operations_effective_date
  CHECK (isfinite(effective_on) AND effective_on <= (created_at AT TIME ZONE 'America/Sao_Paulo')::date);
--> statement-breakpoint
ALTER TABLE games ADD CONSTRAINT games_finite_draw_date CHECK (isfinite(draw_on));
--> statement-breakpoint
ALTER TABLE individual_entries ADD CONSTRAINT individual_entries_reversible_range
  CHECK (amount_cents >= -9223372036854775807);
--> statement-breakpoint
ALTER TABLE bank_entries ADD CONSTRAINT bank_entries_reversible_range
  CHECK (amount_cents >= -9223372036854775807);
--> statement-breakpoint
CREATE TRIGGER participants_no_delete BEFORE DELETE OR TRUNCATE ON participants
  FOR EACH STATEMENT EXECUTE FUNCTION reject_history_change();
--> statement-breakpoint
CREATE TRIGGER games_no_delete BEFORE DELETE OR TRUNCATE ON games
  FOR EACH STATEMENT EXECUTE FUNCTION reject_history_change();
--> statement-breakpoint
CREATE FUNCTION protect_game_snapshot() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.status <> 'open' OR NEW.contribution_cents <> OLD.contribution_cents THEN
    RAISE EXCEPTION 'game is immutable in this state' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END
$$;
--> statement-breakpoint
CREATE TRIGGER games_protect_snapshot BEFORE UPDATE ON games
  FOR EACH ROW EXECUTE FUNCTION protect_game_snapshot();
