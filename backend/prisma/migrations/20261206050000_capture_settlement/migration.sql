BEGIN;

ALTER TABLE payouts ADD COLUMN sandbox BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN provider_reference VARCHAR(80), ADD COLUMN no_transfer_at TIMESTAMP(6),
    ADD COLUMN invalidated_at TIMESTAMP(6);
CREATE UNIQUE INDEX payouts_provider_reference_key ON payouts(provider_reference);
CREATE UNIQUE INDEX payouts_active_sandbox_event_key ON payouts(event_id) WHERE sandbox AND invalidated_at IS NULL
    AND no_transfer_at IS NULL AND status IN ('PENDING', 'READY', 'PROCESSING', 'FAILED');
ALTER TABLE payouts ADD CONSTRAINT sandbox_payout_terms CHECK (NOT sandbox OR (
    gross_amount >= refund_amount AND refund_amount >= 0 AND platform_fee_amount = 0
    AND net_amount = gross_amount - refund_amount AND gross_amount <> 'NaN'::numeric
    AND ((net_amount = 0 AND no_transfer_at IS NOT NULL AND provider_reference IS NULL AND status = 'READY')
        OR (net_amount > 0 AND no_transfer_at IS NULL AND provider_reference IS NOT NULL))
    AND (invalidated_at IS NULL OR status = 'FAILED')
));

ALTER TABLE sandbox_payment_events ALTER COLUMN payment_id DROP NOT NULL;
ALTER TABLE sandbox_payment_events ADD COLUMN payout_id BIGINT REFERENCES payouts(id) ON DELETE NO ACTION ON UPDATE NO ACTION;
ALTER TABLE sandbox_payment_events ADD CONSTRAINT provider_event_resource_check CHECK (
    num_nonnulls(payment_id, payout_id) = 1
    AND ((payout_id IS NOT NULL) = (kind IN ('PAYOUT_COMPLETED', 'PAYOUT_FAILED')))
);
CREATE INDEX sandbox_payment_event_payout_idx ON sandbox_payment_events(payout_id, kind, processed_at);
CREATE FUNCTION protect_provider_payout_event_link() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF OLD.payout_id IS DISTINCT FROM NEW.payout_id THEN
        RAISE EXCEPTION 'Provider event payout link is immutable' USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER immutable_sandbox_event_payout BEFORE UPDATE ON sandbox_payment_events
    FOR EACH ROW EXECUTE FUNCTION protect_provider_payout_event_link();

CREATE TABLE payout_capture_allocations (
    id BIGSERIAL PRIMARY KEY,
    payout_id BIGINT NOT NULL REFERENCES payouts(id) ON DELETE NO ACTION ON UPDATE NO ACTION,
    capture_id BIGINT NOT NULL REFERENCES payment_captures(id) ON DELETE NO ACTION ON UPDATE NO ACTION,
    gross_satang BIGINT NOT NULL CHECK (gross_satang > 0),
    refund_satang BIGINT NOT NULL CHECK (refund_satang IN (0, gross_satang)),
    released_at TIMESTAMP(6)
);
CREATE UNIQUE INDEX payout_capture_allocations_payout_id_capture_id_key ON payout_capture_allocations(payout_id, capture_id);
CREATE UNIQUE INDEX payout_capture_active_key ON payout_capture_allocations(capture_id) WHERE released_at IS NULL;
CREATE INDEX payout_capture_allocations_capture_id_idx ON payout_capture_allocations(capture_id);

CREATE TABLE sandbox_payout_intents (
    payout_id BIGINT PRIMARY KEY REFERENCES payouts(id) ON DELETE NO ACTION ON UPDATE NO ACTION,
    amount_satang BIGINT NOT NULL CHECK (amount_satang BETWEEN 1 AND 99999999999999),
    status payout_status NOT NULL DEFAULT 'PROCESSING' CHECK (status IN ('PROCESSING','PAID','FAILED')),
    attempt INTEGER NOT NULL DEFAULT 1 CHECK (attempt >= 1),
    created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE financial_adjustments (
    refund_id BIGINT PRIMARY KEY REFERENCES refunds(id) ON DELETE NO ACTION ON UPDATE NO ACTION,
    payout_id BIGINT NOT NULL REFERENCES payouts(id) ON DELETE NO ACTION ON UPDATE NO ACTION,
    capture_id BIGINT NOT NULL REFERENCES payment_captures(id) ON DELETE NO ACTION ON UPDATE NO ACTION,
    amount_satang BIGINT NOT NULL CHECK (amount_satang > 0),
    reason TEXT NOT NULL,
    detected_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    resolved_at TIMESTAMP(6)
);
CREATE INDEX financial_adjustments_payout_id_idx ON financial_adjustments(payout_id);

CREATE FUNCTION protect_payout_snapshot() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF TG_OP <> 'INSERT' THEN
        IF (OLD.status = 'PAID' OR OLD.no_transfer_at IS NOT NULL)
            AND (TG_OP = 'DELETE' OR NEW IS DISTINCT FROM OLD) THEN
            RAISE EXCEPTION 'Final payout history is immutable' USING ERRCODE = '23514';
        END IF;
        IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
        IF OLD.sandbox AND ROW(NEW.id, NEW.event_id, NEW.organizer_profile_id, NEW.payout_no, NEW.sandbox,
            NEW.gross_amount, NEW.refund_amount, NEW.platform_fee_amount, NEW.net_amount, NEW.provider_reference, NEW.no_transfer_at)
            IS DISTINCT FROM ROW(OLD.id, OLD.event_id, OLD.organizer_profile_id, OLD.payout_no, OLD.sandbox,
            OLD.gross_amount, OLD.refund_amount, OLD.platform_fee_amount, OLD.net_amount, OLD.provider_reference, OLD.no_transfer_at) THEN
            RAISE EXCEPTION 'Prepared payout accounting is immutable' USING ERRCODE = '23514';
        END IF;
    END IF;
    IF NEW.sandbox AND NEW.status = 'PAID' AND NOT EXISTS (
        SELECT 1 FROM sandbox_payout_intents i JOIN sandbox_payment_events e ON e.payout_id = i.payout_id
        WHERE i.payout_id = NEW.id AND i.status = 'PAID' AND e.kind = 'PAYOUT_COMPLETED' AND e.accepted_at IS NOT NULL
            AND e.facts->>'payoutReference' = NEW.provider_reference AND e.facts->>'amountSatang' = i.amount_satang::text
            AND e.facts->>'attempt' = i.attempt::text AND e.facts->>'currency' = 'THB'
            AND i.amount_satang = NEW.net_amount * 100
    ) THEN
        RAISE EXCEPTION 'Sandbox payout requires trusted confirmation' USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER immutable_payout_snapshot BEFORE INSERT OR UPDATE OR DELETE ON payouts
    FOR EACH ROW EXECUTE FUNCTION protect_payout_snapshot();

CREATE FUNCTION protect_capture_allocation() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE p payouts;
BEGIN
    IF TG_OP = 'DELETE' THEN
        RAISE EXCEPTION 'Capture allocation history must be retained' USING ERRCODE = '23514';
    END IF;
    SELECT * INTO p FROM payouts WHERE id = NEW.payout_id FOR UPDATE;
    IF TG_OP = 'UPDATE' THEN
        IF ROW(NEW.id, NEW.payout_id, NEW.capture_id, NEW.gross_satang, NEW.refund_satang)
                IS DISTINCT FROM ROW(OLD.id, OLD.payout_id, OLD.capture_id, OLD.gross_satang, OLD.refund_satang)
            OR OLD.released_at IS NOT NULL OR NEW.released_at IS NULL OR p.invalidated_at IS NULL
            OR EXISTS (SELECT 1 FROM sandbox_payout_intents WHERE payout_id = p.id) THEN
            RAISE EXCEPTION 'Only unclaimed, invalidated allocations can be released' USING ERRCODE = '23514';
        END IF;
        RETURN NEW;
    END IF;
    IF NOT p.sandbox OR p.status <> 'READY' OR p.invalidated_at IS NOT NULL OR NEW.released_at IS NOT NULL
        OR EXISTS (SELECT 1 FROM sandbox_payout_intents WHERE payout_id = p.id)
        OR NOT EXISTS (
            SELECT 1 FROM payment_captures c JOIN payments a ON a.id = c.payment_id
            LEFT JOIN ticket_orders o ON o.id = a.ticket_order_id LEFT JOIN vendor_applications v ON v.id = a.vendor_application_id
            LEFT JOIN refunds r ON r.capture_id = c.id
            WHERE c.id = NEW.capture_id AND c.amount_satang = NEW.gross_satang AND c.currency = 'THB'
                AND p.event_id = COALESCE(o.event_id, v.event_id)
                AND (c.outcome = 'FULFILLED' OR (c.outcome = 'COMPENSATE' AND NEW.refund_satang = NEW.gross_satang))
                AND (r.id IS NULL OR r.status = 'COMPLETED')
                AND NEW.refund_satang = COALESCE(r.amount * 100, 0)
        ) THEN
        RAISE EXCEPTION 'Allocation must match eligible capture in payout event' USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER capture_allocation_terms BEFORE INSERT OR UPDATE OR DELETE ON payout_capture_allocations
    FOR EACH ROW EXECUTE FUNCTION protect_capture_allocation();

CREATE FUNCTION protect_payout_intent() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF TG_OP = 'DELETE' THEN
        RAISE EXCEPTION 'Provider payout intent must be retained' USING ERRCODE = '23514';
    END IF;
    IF TG_OP = 'UPDATE' AND (OLD.status = 'PAID' OR
        ROW(NEW.payout_id, NEW.amount_satang, NEW.created_at) IS DISTINCT FROM ROW(OLD.payout_id, OLD.amount_satang, OLD.created_at)
        OR (NEW.attempt <> OLD.attempt AND NOT (OLD.status = 'FAILED' AND NEW.status = 'PROCESSING' AND NEW.attempt = OLD.attempt + 1))) THEN
        RAISE EXCEPTION 'Provider payout identity and confirmation are immutable' USING ERRCODE = '23514';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM payouts p WHERE p.id = NEW.payout_id AND p.sandbox
        AND p.invalidated_at IS NULL AND p.provider_reference IS NOT NULL AND p.net_amount * 100 = NEW.amount_satang) THEN
        RAISE EXCEPTION 'Provider intent must match a sandbox payout' USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER sandbox_payout_intent_terms BEFORE INSERT OR UPDATE OR DELETE ON sandbox_payout_intents
    FOR EACH ROW EXECUTE FUNCTION protect_payout_intent();

CREATE FUNCTION protect_legacy_paid_item() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF (TG_OP <> 'INSERT' AND EXISTS (SELECT 1 FROM payouts WHERE id = OLD.payout_id AND status = 'PAID'))
        OR (TG_OP <> 'DELETE' AND EXISTS (SELECT 1 FROM payouts WHERE id = NEW.payout_id AND status = 'PAID')) THEN
        RAISE EXCEPTION 'Paid payout items are immutable' USING ERRCODE = '23514';
    END IF;
    IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER immutable_legacy_paid_item BEFORE INSERT OR UPDATE OR DELETE ON payout_items
    FOR EACH ROW EXECUTE FUNCTION protect_legacy_paid_item();

CREATE FUNCTION verify_payout_allocation_totals() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE ref_id bigint;
DECLARE p payouts;
DECLARE gross numeric;
DECLARE refunded numeric;
BEGIN
    IF TG_TABLE_NAME = 'payouts' THEN ref_id := NEW.id;
    ELSE ref_id := NEW.payout_id;
    END IF;
    SELECT * INTO p FROM payouts WHERE id = ref_id;
    IF NOT p.sandbox OR p.invalidated_at IS NOT NULL THEN RETURN NEW; END IF;
    SELECT COALESCE(sum(gross_satang), 0), COALESCE(sum(refund_satang), 0) INTO gross, refunded
    FROM payout_capture_allocations WHERE payout_id = ref_id AND released_at IS NULL;
    IF p.gross_amount * 100 <> gross OR p.refund_amount * 100 <> refunded THEN
        RAISE EXCEPTION 'Payout totals must equal its capture allocations' USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
END;
$$;
CREATE CONSTRAINT TRIGGER sandbox_payout_allocation_totals AFTER INSERT OR UPDATE ON payouts
    DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION verify_payout_allocation_totals();
CREATE CONSTRAINT TRIGGER sandbox_payout_capture_totals AFTER INSERT OR UPDATE ON payout_capture_allocations
    DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION verify_payout_allocation_totals();

COMMIT;
