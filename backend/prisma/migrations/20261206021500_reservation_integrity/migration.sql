ALTER TABLE "vendor_applications"
    ADD COLUMN "amount_snapshot" DECIMAL(12, 2),
    ADD COLUMN "reservation_expires_at" TIMESTAMP(6),
    ADD CONSTRAINT "vendor_applications_positive_snapshot_check"
        CHECK ("amount_snapshot" IS NULL OR ("amount_snapshot" > 0 AND "amount_snapshot" <> 'NaN'::numeric));

-- Existing rows deliberately remain nullable. New snapshots and deadlines are write-once.
CREATE FUNCTION enforce_vendor_reservation_snapshot() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        IF NEW.amount_snapshot IS NULL OR NEW.reservation_expires_at IS NULL
            OR NEW.reservation_expires_at <= NEW.created_at
            OR NEW.reservation_expires_at > NEW.created_at + INTERVAL '15 minutes'
        THEN
            RAISE EXCEPTION 'A new vendor reservation needs an amount and a valid deadline' USING ERRCODE = '23514';
        END IF;
    ELSIF NEW.amount_snapshot IS DISTINCT FROM OLD.amount_snapshot
        OR NEW.reservation_expires_at IS DISTINCT FROM OLD.reservation_expires_at
    THEN
        RAISE EXCEPTION 'Vendor reservation snapshots are immutable' USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER vendor_reservation_snapshot_guard
    BEFORE INSERT OR UPDATE OF amount_snapshot, reservation_expires_at ON "vendor_applications"
    FOR EACH ROW EXECUTE FUNCTION enforce_vendor_reservation_snapshot();

CREATE TABLE "reservation_exceptions" (
    "resource_type" VARCHAR(24) NOT NULL,
    "resource_id" BIGINT NOT NULL,
    "reason" VARCHAR(48) NOT NULL,
    "detected_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_detected_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolved_at" TIMESTAMP(6),
    "details" JSONB NOT NULL,
    CONSTRAINT "reservation_exceptions_pkey" PRIMARY KEY ("resource_type", "resource_id", "reason")
);

CREATE INDEX "ticket_orders_status_payment_due_at_id_idx" ON "ticket_orders"("status", "payment_due_at", "id");
CREATE INDEX "vendor_applications_status_reservation_expires_at_id_idx" ON "vendor_applications"("status", "reservation_expires_at", "id");
CREATE INDEX "booths_status_hold_expires_at_id_idx" ON "booths"("status", "hold_expires_at", "id");
CREATE INDEX "payments_status_qr_expires_at_id_idx" ON "payments"("status", "qr_expires_at", "id");
