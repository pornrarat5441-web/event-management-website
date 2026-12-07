CREATE OR REPLACE FUNCTION enforce_sandbox_compensation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF TG_OP = 'UPDATE' AND OLD.capture_id IS NOT NULL AND (
        ROW(NEW.capture_id, NEW.payment_id, NEW.amount) IS DISTINCT FROM ROW(OLD.capture_id, OLD.payment_id, OLD.amount)
        OR (OLD.status = 'COMPLETED' AND NEW.status <> OLD.status)
    ) THEN
        RAISE EXCEPTION 'Compensation terms and completed refunds are immutable' USING ERRCODE = '23514';
    END IF;
    IF NEW.capture_id IS NULL AND EXISTS (SELECT 1 FROM payments p WHERE p.id = NEW.payment_id AND p.sandbox) THEN
        RAISE EXCEPTION 'Sandbox refund requires verified capture evidence' USING ERRCODE = '23514';
    END IF;
    IF NEW.capture_id IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM payment_captures c WHERE c.id = NEW.capture_id AND c.payment_id = NEW.payment_id
        AND c.outcome = 'COMPENSATE' AND c.currency = 'THB' AND c.amount_satang = NEW.amount * 100
    ) THEN
        RAISE EXCEPTION 'Compensation must match its verified capture' USING ERRCODE = '23514';
    END IF;
    IF NEW.capture_id IS NOT NULL AND NEW.status = 'COMPLETED' AND NOT EXISTS (
        SELECT 1 FROM sandbox_refund_intents i JOIN sandbox_payment_events e ON e.payment_id = NEW.payment_id
        WHERE i.refund_id = NEW.id AND i.status = 'COMPLETED' AND e.kind = 'REFUND_COMPLETED'
          AND e.accepted_at IS NOT NULL AND e.facts->>'refundReference' = i.reference
          AND e.facts->>'amountSatang' = i.amount_satang::text AND e.facts->>'currency' = 'THB'
    ) THEN
        RAISE EXCEPTION 'Sandbox refund completion requires accepted provider evidence' USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
END;
$$;
