DO $$
DECLARE ref_time timestamp := CURRENT_TIMESTAMP;
BEGIN
    IF NOT EXISTS (SELECT 1 FROM payments p JOIN refunds r ON r.payment_id = p.id
        JOIN vendor_applications a ON a.id = p.vendor_application_id
        WHERE p.id = 960 AND r.id = 970 AND a.id = 950 AND NOT p.sandbox AND r.capture_id IS NULL
        AND p.amount = 125.50 AND r.amount = 125.50 AND r.status = 'COMPLETED' AND a.amount_snapshot IS NULL) THEN
        RAISE EXCEPTION 'Historical financial facts changed';
    END IF;
    IF EXISTS (SELECT 1 FROM sandbox_payment_intents) OR EXISTS (SELECT 1 FROM payment_captures) THEN
        RAISE EXCEPTION 'Unsupported historical sandbox provenance';
    END IF;
    IF to_regclass('payments_sandbox_active_order_key') IS NULL OR to_regclass('payments_sandbox_active_application_key') IS NULL
        OR to_regclass('refunds_capture_id_key') IS NULL OR to_regclass('sandbox_payment_event_queue_idx') IS NULL THEN
        RAISE EXCEPTION 'Missing financial integrity indexes';
    END IF;

    INSERT INTO vendor_applications (id, event_id, vendor_profile_id, booth_id, status, created_at, amount_snapshot, reservation_expires_at)
    VALUES (951, 920, 911, 940, 'PENDING_PAYMENT', ref_time, 19.99, ref_time + INTERVAL '15 minutes');
    BEGIN
        INSERT INTO payments (payment_no, vendor_application_id, payer_user_id, amount, sandbox, provider_reference, qr_expires_at)
        VALUES ('invalid-sandbox-amount', 951, 902, 20, true, 'sbx_pi_bad', ref_time + INTERVAL '2 minutes');
        RAISE EXCEPTION 'Accepted mismatched amount';
    EXCEPTION WHEN check_violation THEN NULL;
    END;
    BEGIN
        INSERT INTO payments (payment_no, vendor_application_id, payer_user_id, amount, sandbox, provider_reference, qr_expires_at)
        VALUES ('invalid-sandbox-payer', 951, 901, 19.99, true, 'sbx_pi_bad', ref_time + INTERVAL '2 minutes');
        RAISE EXCEPTION 'Accepted mismatched payer';
    EXCEPTION WHEN check_violation THEN NULL;
    END;
    SET CONSTRAINTS sandbox_payment_has_intent IMMEDIATE;
    BEGIN
        INSERT INTO payments (payment_no, vendor_application_id, payer_user_id, amount, sandbox, provider_reference, qr_expires_at)
        VALUES ('missing-sandbox-intent', 951, 902, 19.99, true, 'sbx_pi_bad', ref_time + INTERVAL '2 minutes');
        RAISE EXCEPTION 'Accepted attempt without durable intent';
    EXCEPTION WHEN check_violation THEN NULL;
    END;
END;
$$;
\echo Verified populated M4 upgrade and sandbox constraints
