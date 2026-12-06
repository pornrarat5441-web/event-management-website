BEGIN;

CREATE TYPE sandbox_intent_status AS ENUM ('PENDING', 'CAPTURED', 'FAILED', 'EXPIRED');
CREATE TYPE payment_capture_outcome AS ENUM ('PENDING', 'FULFILLED', 'COMPENSATE', 'REVIEW');
ALTER TABLE payments ADD COLUMN sandbox BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE refunds ADD COLUMN capture_id BIGINT;

CREATE TABLE sandbox_payment_intents (
    payment_id BIGINT PRIMARY KEY REFERENCES payments(id) ON DELETE NO ACTION ON UPDATE NO ACTION,
    reference VARCHAR(80) NOT NULL UNIQUE,
    amount_satang BIGINT NOT NULL CHECK (amount_satang BETWEEN 1 AND 999999999999),
    expires_at TIMESTAMP(6) NOT NULL,
    status sandbox_intent_status NOT NULL DEFAULT 'PENDING',
    created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE sandbox_payment_events (
    id BIGSERIAL PRIMARY KEY,
    event_key VARCHAR(80) NOT NULL UNIQUE,
    payment_id BIGINT NOT NULL REFERENCES payments(id) ON DELETE NO ACTION ON UPDATE NO ACTION,
    kind VARCHAR(24) NOT NULL,
    facts JSONB NOT NULL,
    recorded_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    deliver_at TIMESTAMP(6),
    accepted_at TIMESTAMP(6),
    processed_at TIMESTAMP(6),
    retry_at TIMESTAMP(6),
    attempts INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX sandbox_payment_event_queue_idx
    ON sandbox_payment_events(processed_at, accepted_at, deliver_at, id);
CREATE INDEX sandbox_payment_event_payment_idx ON sandbox_payment_events(payment_id, kind, processed_at);

CREATE TABLE payment_captures (
    id BIGSERIAL PRIMARY KEY,
    reference VARCHAR(80) NOT NULL UNIQUE,
    payment_id BIGINT NOT NULL REFERENCES payments(id) ON DELETE NO ACTION ON UPDATE NO ACTION,
    amount_satang BIGINT NOT NULL CHECK (amount_satang BETWEEN 1 AND 999999999999),
    currency CHAR(3) NOT NULL CHECK (currency ~ '^[A-Z]{3}$'),
    occurred_at TIMESTAMP(6) NOT NULL,
    outcome payment_capture_outcome NOT NULL DEFAULT 'PENDING',
    reason VARCHAR(48),
    fulfilled_order_id BIGINT UNIQUE REFERENCES ticket_orders(id) ON DELETE NO ACTION ON UPDATE NO ACTION,
    fulfilled_vendor_id BIGINT UNIQUE REFERENCES vendor_applications(id) ON DELETE NO ACTION ON UPDATE NO ACTION,
    recorded_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT capture_entitlement_check CHECK (
        (outcome = 'FULFILLED' AND num_nonnulls(fulfilled_order_id, fulfilled_vendor_id) = 1)
        OR (outcome <> 'FULFILLED' AND num_nonnulls(fulfilled_order_id, fulfilled_vendor_id) = 0)
    )
);
CREATE INDEX payment_captures_payment_id_outcome_idx ON payment_captures(payment_id, outcome);

ALTER TABLE refunds ADD CONSTRAINT refunds_capture_id_fkey FOREIGN KEY (capture_id)
    REFERENCES payment_captures(id) ON DELETE NO ACTION ON UPDATE NO ACTION;
CREATE UNIQUE INDEX refunds_capture_id_key ON refunds(capture_id);

CREATE TABLE sandbox_refund_intents (
    refund_id BIGINT PRIMARY KEY REFERENCES refunds(id) ON DELETE NO ACTION ON UPDATE NO ACTION,
    reference VARCHAR(80) NOT NULL UNIQUE,
    amount_satang BIGINT NOT NULL CHECK (amount_satang BETWEEN 1 AND 999999999999),
    status refund_status NOT NULL DEFAULT 'PROCESSING',
    created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX payments_sandbox_provider_reference_key ON payments(provider_reference) WHERE sandbox;
CREATE UNIQUE INDEX payments_sandbox_active_order_key ON payments(ticket_order_id)
    WHERE sandbox AND status = 'PENDING' AND ticket_order_id IS NOT NULL;
CREATE UNIQUE INDEX payments_sandbox_active_application_key ON payments(vendor_application_id)
    WHERE sandbox AND status = 'PENDING' AND vendor_application_id IS NOT NULL;
CREATE INDEX refunds_sandbox_work_idx ON refunds(status, id) WHERE capture_id IS NOT NULL;

CREATE FUNCTION enforce_sandbox_payment() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE parent_payer bigint;
DECLARE parent_amount numeric;
DECLARE parent_deadline timestamp;
BEGIN
    IF TG_OP = 'UPDATE' THEN
        IF OLD.sandbox IS DISTINCT FROM NEW.sandbox OR (OLD.sandbox AND
            ROW(OLD.ticket_order_id, OLD.vendor_application_id, OLD.payer_user_id, OLD.amount,
                OLD.provider_reference, OLD.qr_expires_at, OLD.qr_payload) IS DISTINCT FROM
            ROW(NEW.ticket_order_id, NEW.vendor_application_id, NEW.payer_user_id, NEW.amount,
                NEW.provider_reference, NEW.qr_expires_at, NEW.qr_payload)) THEN
            RAISE EXCEPTION 'Sandbox payment terms are immutable' USING ERRCODE = '23514';
        END IF;
        RETURN NEW;
    END IF;
    IF NOT NEW.sandbox THEN RETURN NEW; END IF;

    IF NEW.ticket_order_id IS NOT NULL THEN
        SELECT user_id, total_amount, payment_due_at INTO parent_payer, parent_amount, parent_deadline
        FROM ticket_orders WHERE id = NEW.ticket_order_id;
    ELSE
        SELECT v.user_id, a.amount_snapshot, a.reservation_expires_at INTO parent_payer, parent_amount, parent_deadline
        FROM vendor_applications a JOIN vendor_profiles v ON v.id = a.vendor_profile_id
        WHERE a.id = NEW.vendor_application_id;
    END IF;

    IF parent_payer IS DISTINCT FROM NEW.payer_user_id OR parent_amount IS DISTINCT FROM NEW.amount
        OR NEW.amount <= 0 OR NEW.amount = 'NaN'::numeric OR parent_deadline IS NULL
        OR NEW.qr_expires_at IS NULL OR NEW.qr_expires_at > parent_deadline
        OR NEW.provider_reference IS NULL OR NEW.provider_reference NOT LIKE 'sbx_pi_%' THEN
        RAISE EXCEPTION 'Sandbox payment does not match reservation terms' USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER sandbox_payment_terms BEFORE INSERT OR UPDATE ON payments
    FOR EACH ROW EXECUTE FUNCTION enforce_sandbox_payment();

CREATE FUNCTION verify_sandbox_intent() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF NEW.sandbox AND NOT EXISTS (
        SELECT 1 FROM sandbox_payment_intents i WHERE i.payment_id = NEW.id
        AND i.reference = NEW.provider_reference AND i.amount_satang = NEW.amount * 100
        AND i.expires_at = NEW.qr_expires_at
    ) THEN
        RAISE EXCEPTION 'Sandbox payment has no matching durable intent' USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
END;
$$;
CREATE CONSTRAINT TRIGGER sandbox_payment_has_intent AFTER INSERT ON payments DEFERRABLE INITIALLY DEFERRED
    FOR EACH ROW EXECUTE FUNCTION verify_sandbox_intent();

CREATE FUNCTION protect_sandbox_evidence() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF TG_TABLE_NAME = 'sandbox_payment_events' THEN
        IF ROW(NEW.event_key, NEW.payment_id, NEW.kind, NEW.facts) IS DISTINCT FROM
            ROW(OLD.event_key, OLD.payment_id, OLD.kind, OLD.facts) THEN
            RAISE EXCEPTION 'Provider event facts are immutable' USING ERRCODE = '23514';
        END IF;
    ELSIF TG_TABLE_NAME = 'payment_captures' THEN
        IF ROW(NEW.reference, NEW.payment_id, NEW.amount_satang, NEW.currency, NEW.occurred_at) IS DISTINCT FROM
            ROW(OLD.reference, OLD.payment_id, OLD.amount_satang, OLD.currency, OLD.occurred_at)
            OR (OLD.outcome <> 'PENDING' AND ROW(NEW.outcome, NEW.fulfilled_order_id, NEW.fulfilled_vendor_id)
                IS DISTINCT FROM ROW(OLD.outcome, OLD.fulfilled_order_id, OLD.fulfilled_vendor_id)) THEN
            RAISE EXCEPTION 'Verified capture facts and final decisions are immutable' USING ERRCODE = '23514';
        END IF;
    ELSIF TG_TABLE_NAME = 'sandbox_payment_intents' THEN
        IF ROW(NEW.payment_id, NEW.reference, NEW.amount_satang, NEW.expires_at)
            IS DISTINCT FROM ROW(OLD.payment_id, OLD.reference, OLD.amount_satang, OLD.expires_at) THEN
            RAISE EXCEPTION 'Sandbox intent terms are immutable' USING ERRCODE = '23514';
        END IF;
    ELSIF ROW(NEW.refund_id, NEW.reference, NEW.amount_satang)
        IS DISTINCT FROM ROW(OLD.refund_id, OLD.reference, OLD.amount_satang) THEN
        RAISE EXCEPTION 'Sandbox refund intent terms are immutable' USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER immutable_sandbox_event BEFORE UPDATE ON sandbox_payment_events
    FOR EACH ROW EXECUTE FUNCTION protect_sandbox_evidence();
CREATE TRIGGER immutable_sandbox_capture BEFORE UPDATE ON payment_captures
    FOR EACH ROW EXECUTE FUNCTION protect_sandbox_evidence();
CREATE TRIGGER immutable_sandbox_payment_intent BEFORE UPDATE ON sandbox_payment_intents
    FOR EACH ROW EXECUTE FUNCTION protect_sandbox_evidence();
CREATE TRIGGER immutable_sandbox_refund_intent BEFORE UPDATE ON sandbox_refund_intents
    FOR EACH ROW EXECUTE FUNCTION protect_sandbox_evidence();

CREATE FUNCTION enforce_sandbox_capture_links() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM payments p WHERE p.id = NEW.payment_id AND p.sandbox
        AND (NEW.outcome <> 'FULFILLED' OR
            (p.ticket_order_id IS NOT DISTINCT FROM NEW.fulfilled_order_id
            AND p.vendor_application_id IS NOT DISTINCT FROM NEW.fulfilled_vendor_id
            AND NEW.currency = 'THB' AND NEW.amount_satang = p.amount * 100))) THEN
        RAISE EXCEPTION 'Capture fulfillment does not match its payment' USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER sandbox_capture_links BEFORE INSERT OR UPDATE ON payment_captures
    FOR EACH ROW EXECUTE FUNCTION enforce_sandbox_capture_links();

CREATE FUNCTION enforce_sandbox_compensation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF TG_OP = 'UPDATE' AND OLD.capture_id IS NOT NULL AND
        ROW(NEW.capture_id, NEW.payment_id, NEW.amount) IS DISTINCT FROM ROW(OLD.capture_id, OLD.payment_id, OLD.amount) THEN
        RAISE EXCEPTION 'Compensation terms are immutable' USING ERRCODE = '23514';
    END IF;
    IF NEW.capture_id IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM payment_captures c WHERE c.id = NEW.capture_id AND c.payment_id = NEW.payment_id
        AND c.outcome = 'COMPENSATE' AND c.currency = 'THB' AND c.amount_satang = NEW.amount * 100
    ) THEN
        RAISE EXCEPTION 'Compensation must match its verified capture' USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER sandbox_compensation_terms BEFORE INSERT OR UPDATE ON refunds
    FOR EACH ROW EXECUTE FUNCTION enforce_sandbox_compensation();

COMMIT;
