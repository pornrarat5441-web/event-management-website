-- Historical financial evidence retained as-is on a populated M4 schema.
INSERT INTO refunds (id, refund_no, payment_id, amount, reason, status, completed_at)
VALUES (970, 'fixture-upgrade-970', 960, 125.50, 'historical fixture', 'COMPLETED', CURRENT_TIMESTAMP);
