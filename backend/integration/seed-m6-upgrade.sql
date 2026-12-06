-- Synthetic populated M5 ledger created before applying either M6 migration.
BEGIN;
INSERT INTO booths (id, event_id, booth_type_id, booth_code)
VALUES (941, 920, 930, 'UPGRADE-2');
INSERT INTO vendor_applications (id, event_id, vendor_profile_id, booth_id, status,
    amount_snapshot, reservation_expires_at, paid_at)
VALUES (952, 920, 911, 941, 'PAID_PENDING_REVIEW', 123.45, CURRENT_TIMESTAMP + INTERVAL '15 minutes', CURRENT_TIMESTAMP);
UPDATE booths SET status = 'RESERVED_PENDING_REVIEW', held_by_application_id = 952 WHERE id = 941;
INSERT INTO payments (id, payment_no, vendor_application_id, payer_user_id, amount, status, paid_at,
    sandbox, provider_reference, qr_expires_at)
VALUES (962, 'fixture-m6-paid', 952, 902, 123.45, 'PAID', CURRENT_TIMESTAMP,
    true, 'sbx_pi_00000000-0000-4000-8000-000000000001', CURRENT_TIMESTAMP + INTERVAL '5 minutes');
INSERT INTO sandbox_payment_intents (payment_id, reference, amount_satang, expires_at, status)
SELECT id, provider_reference, 12345, qr_expires_at, 'CAPTURED' FROM payments WHERE id = 962;
INSERT INTO payment_captures (id, reference, payment_id, amount_satang, currency, occurred_at, outcome, fulfilled_vendor_id, reason)
VALUES (982, 'sbx_cap_00000000-0000-4000-8000-000000000001', 962, 12345, 'THB', CURRENT_TIMESTAMP, 'FULFILLED', 952, NULL),
       (983, 'sbx_cap_00000000-0000-4000-8000-000000000002', 962, 12345, 'THB', CURRENT_TIMESTAMP, 'COMPENSATE', NULL, 'DUPLICATE_CAPTURE');
INSERT INTO refunds (id, refund_no, payment_id, capture_id, amount, reason, status, provider_reference)
VALUES (972, 'sbx_rf_00000000-0000-4000-8000-000000000001', 962, 983, 123.45, 'DUPLICATE_CAPTURE',
    'PROCESSING', 'sbx_rf_00000000-0000-4000-8000-000000000001');
INSERT INTO sandbox_refund_intents (refund_id, reference, amount_satang, status)
VALUES (972, 'sbx_rf_00000000-0000-4000-8000-000000000001', 12345, 'COMPLETED');
INSERT INTO sandbox_payment_events (id, event_key, payment_id, kind, facts, accepted_at, processed_at)
VALUES (990, 'sbx_evt_00000000-0000-4000-8000-000000000001', 962, 'REFUND_COMPLETED',
    '{"refundReference":"sbx_rf_00000000-0000-4000-8000-000000000001","captureReference":"sbx_cap_00000000-0000-4000-8000-000000000002","amountSatang":"12345","currency":"THB"}',
    CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);
UPDATE refunds SET status = 'COMPLETED', completed_at = CURRENT_TIMESTAMP WHERE id = 972;
INSERT INTO payouts (id, payout_no, organizer_profile_id, event_id, gross_amount, net_amount, status, paid_at)
VALUES (995, 'historical-payout-fixture', 910, 920, 125.50, 125.50, 'PAID', CURRENT_TIMESTAMP);
INSERT INTO payout_items (id, payout_id, payment_id, amount) VALUES (996, 995, 960, 125.50);
COMMIT;
