BEGIN;

LOCK TABLE vendor_categories IN SHARE ROW EXCLUSIVE MODE;

DO $seed$
DECLARE
    category_name text;
    matching_count bigint;
BEGIN
    FOREACH category_name IN ARRAY ARRAY[
        'อาหาร',
        'เครื่องดื่ม',
        'แฟชั่น',
        'ความงาม',
        'สุขภาพ',
        'ศิลปะและงานคราฟต์',
        'บ้านและไลฟ์สไตล์',
        'สัตว์เลี้ยง',
        'เทคโนโลยี',
        'หนังสือและเครื่องเขียน',
        'เด็กและครอบครัว',
        'กีฬา',
        'ต้นไม้',
        'บริการ',
        'ของสะสม',
        'ดนตรี'
    ]
    LOOP
        SELECT count(*)
        INTO matching_count
        FROM vendor_categories
        WHERE name = category_name
        AND parent_id IS NULL;

        IF matching_count > 1 THEN
            RAISE EXCEPTION
                'Duplicate main category: %', category_name;
        END IF;

        IF matching_count = 0 THEN
            INSERT INTO vendor_categories (
                name,
                parent_id,
                is_active
            )
            VALUES (
                category_name,
                NULL,
                true
            );
        END IF;
    END LOOP;
END;
$seed$;

COMMIT;