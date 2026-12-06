DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM refunds r JOIN payment_captures c ON c.id = r.capture_id
        JOIN sandbox_payment_events e ON e.payment_id = c.payment_id
        WHERE r.id = 972 AND c.id = 983 AND e.id = 990 AND r.effect = 'NONE' AND r.status = 'COMPLETED'
          AND c.outcome = 'COMPENSATE' AND e.payout_id IS NULL AND r.amount = 123.45)
        OR NOT EXISTS (SELECT 1 FROM payment_captures c JOIN vendor_applications a ON a.id = c.fulfilled_vendor_id
        JOIN booths b ON b.held_by_application_id = a.id
        WHERE c.id = 982 AND a.id = 952 AND a.reviewed_by_user_id IS NULL AND b.id = 941)
        OR NOT EXISTS (SELECT 1 FROM payouts p JOIN payout_items i ON i.payout_id = p.id
        WHERE p.id = 995 AND i.id = 996 AND p.status = 'PAID' AND NOT p.sandbox AND i.payment_id = 960)
        OR EXISTS (SELECT 1 FROM payout_capture_allocations)
        OR to_regclass('payout_capture_active_key') IS NULL
        OR NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'sandbox_payout_allocation_totals') THEN
        RAISE EXCEPTION 'Historical or M5 financial identity changed, or an M6 invariant is missing';
    END IF;
    BEGIN
        UPDATE payouts SET net_amount = 0 WHERE id = 995;
        RAISE EXCEPTION 'Legacy paid payout became mutable';
    EXCEPTION WHEN check_violation THEN NULL;
    END;
    BEGIN
        INSERT INTO refunds (refund_no, payment_id, capture_id, amount, reason, effect)
        VALUES ('wrong-effect', 962, 982, 123.45, 'invalid test', 'REVOKE_TICKET');
        RAISE EXCEPTION 'Refund could use the wrong entitlement effect';
    EXCEPTION WHEN check_violation THEN NULL;
    END;
END;
$$;
\echo Verified populated M5 upgrade, historical payout integrity and capture-specific refund guard
