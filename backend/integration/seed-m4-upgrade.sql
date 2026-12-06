-- The runner applies the original three migrations before inserting these synthetic rows.
INSERT INTO users (id, email, password_hash, first_name, last_name, role, account_status)
VALUES (901, 'm4-legacy-organizer@example.invalid', 'fixture-only', 'Test', 'Organizer', 'ORGANIZER', 'ACTIVE'),
       (902, 'm4-legacy-vendor@example.invalid', 'fixture-only', 'Test', 'Vendor', 'VENDOR', 'ACTIVE');
INSERT INTO organizer_profiles (id, user_id, organization_name) VALUES (910, 901, 'Fixture organizer');
INSERT INTO vendor_profiles (id, user_id, shop_name) VALUES (911, 902, 'Fixture shop');
INSERT INTO events (id, organizer_profile_id, title, slug, start_at, end_at, status)
VALUES (920, 910, 'Upgrade fixture', 'm4-upgrade-fixture', CURRENT_TIMESTAMP + INTERVAL '1 day', CURRENT_TIMESTAMP + INTERVAL '2 days', 'PUBLISHED');
INSERT INTO booth_types (id, event_id, name, price) VALUES (930, 920, 'Fixture booth type', 499.99);
INSERT INTO booths (id, event_id, booth_type_id, booth_code) VALUES (940, 920, 930, 'UPGRADE-1');
INSERT INTO vendor_applications (id, event_id, vendor_profile_id, booth_id, status)
VALUES (950, 920, 911, 940, 'CANCELLED');
INSERT INTO payments (id, payment_no, vendor_application_id, payer_user_id, amount, status)
VALUES (960, 'fixture-upgrade-960', 950, 902, 125.50, 'CANCELLED');
