INSERT INTO event_categories (name, icon) VALUES
    ('อาหาร', NULL),
    ('เครื่องดื่ม', NULL),
    ('แฟชั่น', NULL),
    ('ความงาม', NULL),
    ('สุขภาพ', NULL),
    ('ศิลปะและงานคราฟต์', NULL),
    ('บ้านและไลฟ์สไตล์', NULL),
    ('สัตว์เลี้ยง', NULL),
    ('เทคโนโลยี', NULL),
    ('หนังสือและเครื่องเขียน', NULL),
    ('เด็กและครอบครัว', NULL),
    ('กีฬา', NULL),
    ('ต้นไม้', NULL),
    ('บริการ', NULL),
    ('ของสะสม', NULL),
    ('ดนตรี', NULL)
ON CONFLICT (name) DO NOTHING;