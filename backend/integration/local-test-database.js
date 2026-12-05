import { readFileSync } from 'node:fs';
import { parse } from 'dotenv';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/index.js';

export async function connectLocalTestDatabase() {
    const { TEST_DATABASE_URL } = parse(readFileSync(new URL('../.env.test', import.meta.url)));
    const url = new URL(TEST_DATABASE_URL);
    const directory = process.env.EVENTHUB_TEST_DATA_DIRECTORY;

    if (
        !['postgres:', 'postgresql:'].includes(url.protocol)
        || url.hostname !== '127.0.0.1'
        || url.pathname !== '/eventhub_test'
        || url.search
        || !directory
    ) {
        throw new Error('M2 tests require a loopback eventhub_test database with a known data directory');
    }

    const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: url.href }) });
    try {
        const [identity] = await prisma.$queryRaw`
            SELECT current_database() AS database, host(inet_server_addr()) AS host,
                   current_setting('data_directory') AS directory
        `;
        if (
            identity.database !== 'eventhub_test'
            || identity.host !== '127.0.0.1'
            || identity.directory !== directory
        ) {
            throw new Error('Connected database is not the isolated M2 test cluster');
        }
        return prisma;
    } catch (error) {
        await prisma.$disconnect();
        throw error;
    }
}
