//ใช้ migrate deploy เพราะเป็นการนำ migrations ที่มีอยู่แล้วไปใช้ และไม่ต้องใช้ shadow database
import { readFileSync } from 'node:fs';
import { parse } from 'dotenv';
import { defineConfig } from 'prisma/config';

// อ่านเฉพาะไฟล์ค่าทดสอบ ไม่ใช้ DATABASE_URL ของแอป
const testEnv = parse(
    readFileSync(new URL('./.env.test', import.meta.url)),
);

const testDatabaseUrl = testEnv.TEST_DATABASE_URL;

if (!testDatabaseUrl) {
    throw new Error('TEST_DATABASE_URL is missing from .env.test');
}

let databaseUrl: URL;

try {
    databaseUrl = new URL(testDatabaseUrl);
} catch {
    throw new Error('TEST_DATABASE_URL must be a valid PostgreSQL URL');
}

if (
    !['postgresql:', 'postgres:'].includes(databaseUrl.protocol)
    || databaseUrl.pathname !== '/eventhub_test'
) {
    throw new Error(
        'Test migrations must target the eventhub_test database',
    );
}

// ป้องกันการระบุชื่อฐานข้อมูลซ้ำผ่าน query parameter
if (
    databaseUrl.searchParams.has('dbname')
    || databaseUrl.searchParams.has('database')
) {
    throw new Error(
        'Specify eventhub_test in the URL path only',
    );
}

export default defineConfig({
    schema: 'prisma/schema.prisma',
    migrations: {
        path: 'prisma/migrations',
    },
    datasource: {
        url: testDatabaseUrl,
    },
});