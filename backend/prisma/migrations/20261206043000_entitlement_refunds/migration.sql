BEGIN;

ALTER TABLE vendor_applications ADD COLUMN reviewed_by_user_id BIGINT
    REFERENCES users(id) ON DELETE NO ACTION ON UPDATE NO ACTION;
ALTER TABLE tickets ADD COLUMN admission_suspended_at TIMESTAMP(6);
ALTER TABLE notifications ADD COLUMN deduplication_key VARCHAR(120);
CREATE UNIQUE INDEX notifications_deduplication_key_key ON notifications(deduplication_key);
ALTER TABLE refunds ADD COLUMN effect VARCHAR(24) NOT NULL DEFAULT 'NONE',
    ADD COLUMN effect_applied_at TIMESTAMP(6);
ALTER TABLE refunds ADD CONSTRAINT refunds_effect_check CHECK (
    effect IN ('NONE', 'RELEASE_BOOTH', 'REVOKE_TICKET')
    AND (effect = 'NONE' OR capture_id IS NOT NULL)
    AND (effect_applied_at IS NULL OR (status = 'COMPLETED' AND effect <> 'NONE'))
);

CREATE OR REPLACE FUNCTION enforce_sandbox_compensation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF TG_OP = 'UPDATE' AND OLD.capture_id IS NOT NULL THEN
        IF ROW(NEW.capture_id, NEW.payment_id, NEW.amount, NEW.reason, NEW.effect, NEW.refund_no)
            IS DISTINCT FROM ROW(OLD.capture_id, OLD.payment_id, OLD.amount, OLD.reason, OLD.effect, OLD.refund_no)
            OR (OLD.provider_reference IS NOT NULL AND NEW.provider_reference IS DISTINCT FROM OLD.provider_reference)
            OR (OLD.status = 'COMPLETED' AND ROW(NEW.status, NEW.completed_at) IS DISTINCT FROM ROW(OLD.status, OLD.completed_at))
            OR (OLD.effect_applied_at IS NOT NULL AND NEW.effect_applied_at IS DISTINCT FROM OLD.effect_applied_at) THEN
            RAISE EXCEPTION 'Verified refund terms and completion history are immutable' USING ERRCODE = '23514';
        END IF;
    END IF;
    IF NEW.capture_id IS NULL AND EXISTS (SELECT 1 FROM payments WHERE id = NEW.payment_id AND sandbox) THEN
        RAISE EXCEPTION 'Sandbox refund requires verified capture evidence' USING ERRCODE = '23514';
    END IF;
    IF NEW.capture_id IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM payment_captures c WHERE c.id = NEW.capture_id AND c.payment_id = NEW.payment_id
          AND c.currency = 'THB' AND c.amount_satang = NEW.amount * 100
          AND ((c.outcome = 'COMPENSATE' AND NEW.effect = 'NONE')
            OR (c.outcome = 'FULFILLED' AND c.fulfilled_vendor_id IS NOT NULL AND NEW.effect = 'RELEASE_BOOTH')
            OR (c.outcome = 'FULFILLED' AND c.fulfilled_order_id IS NOT NULL AND NEW.effect = 'REVOKE_TICKET'))
    ) THEN
        RAISE EXCEPTION 'Refund effect and amount must match its verified capture' USING ERRCODE = '23514';
    END IF;
    IF NEW.capture_id IS NOT NULL AND NEW.status = 'COMPLETED' AND NOT EXISTS (
        SELECT 1 FROM sandbox_refund_intents i
        JOIN sandbox_payment_events e ON e.payment_id = NEW.payment_id
        JOIN payment_captures c ON c.id = NEW.capture_id
        WHERE i.refund_id = NEW.id AND i.status = 'COMPLETED' AND e.kind = 'REFUND_COMPLETED'
          AND e.accepted_at IS NOT NULL AND e.facts->>'refundReference' = i.reference
          AND e.facts->>'captureReference' = c.reference
          AND e.facts->>'amountSatang' = i.amount_satang::text AND e.facts->>'currency' = 'THB'
    ) THEN
        RAISE EXCEPTION 'Sandbox refund completion requires accepted provider evidence' USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
END;
$$;

CREATE FUNCTION protect_vendor_review() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF OLD.reviewed_by_user_id IS NOT NULL AND
        ROW(OLD.reviewed_by_user_id, OLD.reviewed_at, OLD.approved_at, OLD.rejected_at, OLD.rejection_reason)
        IS DISTINCT FROM ROW(NEW.reviewed_by_user_id, NEW.reviewed_at, NEW.approved_at, NEW.rejected_at, NEW.rejection_reason) THEN
        RAISE EXCEPTION 'Recorded Organizer review is immutable' USING ERRCODE = '23514';
    END IF;
    IF OLD.reviewed_by_user_id IS NULL AND NEW.reviewed_by_user_id IS NOT NULL AND (
        OLD.status <> 'PAID_PENDING_REVIEW' OR NEW.reviewed_at IS NULL
        OR NOT COALESCE(
            (NEW.status = 'CONFIRMED' AND NEW.approved_at = NEW.reviewed_at AND NEW.rejected_at IS NULL)
            OR (NEW.status = 'REJECTED' AND NEW.rejected_at = NEW.reviewed_at AND NEW.approved_at IS NULL
                AND char_length(btrim(NEW.rejection_reason)) BETWEEN 1 AND 1000), false)
        OR NOT EXISTS (
            SELECT 1 FROM events e JOIN organizer_profiles p ON p.id = e.organizer_profile_id
            WHERE e.id = NEW.event_id AND p.user_id = NEW.reviewed_by_user_id
        )
    ) THEN
        RAISE EXCEPTION 'Review must preserve the recorded owner and outcome' USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER immutable_vendor_review BEFORE UPDATE ON vendor_applications
    FOR EACH ROW EXECUTE FUNCTION protect_vendor_review();

CREATE TABLE event_cancellations (
    event_id BIGINT PRIMARY KEY REFERENCES events(id) ON DELETE NO ACTION ON UPDATE NO ACTION,
    operation_key UUID NOT NULL UNIQUE,
    reason TEXT NOT NULL CHECK (char_length(btrim(reason)) BETWEEN 1 AND 1000),
    requested_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

COMMIT;
