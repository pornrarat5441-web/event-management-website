DO $$
DECLARE inserted bigint;
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM vendor_applications a
        JOIN booths b ON b.id = a.booth_id
        JOIN booth_types t ON t.id = b.booth_type_id
        JOIN payments p ON p.vendor_application_id = a.id
        WHERE a.id = 950 AND a.event_id = 920 AND a.vendor_profile_id = 911 AND a.booth_id = 940
          AND a.status = 'CANCELLED' AND a.amount_snapshot IS NULL AND a.reservation_expires_at IS NULL
          AND b.status = 'AVAILABLE' AND t.price = 499.99 AND p.id = 960 AND p.amount = 125.50
    ) THEN RAISE EXCEPTION 'Legacy identity, relationship or amount changed'; END IF;

    IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'vendor_reservation_snapshot_guard' AND NOT tgisinternal)
        OR to_regclass('ticket_orders_status_payment_due_at_id_idx') IS NULL
        OR to_regclass('vendor_applications_status_reservation_expires_at_id_idx') IS NULL
        OR to_regclass('payments_status_qr_expires_at_id_idx') IS NULL
        OR to_regclass('booths_status_hold_expires_at_id_idx') IS NULL
    THEN RAISE EXCEPTION 'Expected M4 objects are missing'; END IF;

    BEGIN
        INSERT INTO vendor_applications(event_id, vendor_profile_id, booth_id) VALUES (920, 911, 940);
        RAISE EXCEPTION 'New row without snapshot/deadline was accepted';
    EXCEPTION WHEN check_violation THEN NULL; END;

    BEGIN
        INSERT INTO vendor_applications(event_id, vendor_profile_id, booth_id, amount_snapshot, reservation_expires_at)
        VALUES (920, 911, 940, 'NaN', CURRENT_TIMESTAMP + INTERVAL '5 minutes');
        RAISE EXCEPTION 'New non-finite price was accepted';
    EXCEPTION WHEN check_violation THEN NULL; END;

    INSERT INTO vendor_applications(event_id, vendor_profile_id, booth_id, amount_snapshot, reservation_expires_at)
    VALUES (920, 911, 940, 19.99, CURRENT_TIMESTAMP + INTERVAL '5 minutes') RETURNING id INTO inserted;

    BEGIN
        UPDATE vendor_applications SET amount_snapshot = 25.25 WHERE id = inserted;
        RAISE EXCEPTION 'Immutable amount snapshot was overwritten';
    EXCEPTION WHEN check_violation THEN NULL; END;

    BEGIN
        UPDATE vendor_applications SET reservation_expires_at = CURRENT_TIMESTAMP + INTERVAL '10 minutes' WHERE id = inserted;
        RAISE EXCEPTION 'Immutable deadline was overwritten';
    EXCEPTION WHEN check_violation THEN NULL; END;

    IF NOT EXISTS (SELECT 1 FROM vendor_applications WHERE id = inserted AND amount_snapshot = 19.99)
    THEN RAISE EXCEPTION 'Exact amount was not preserved'; END IF;
END;
$$;
SELECT 'Verified M3 upgrade, legacy nulls, indexes and immutable new reservations' AS result;
