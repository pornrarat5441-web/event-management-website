// ไฟล์นี้สร้างตัวเชื่อมฐานข้อมูลหนึ่งตัวให้ไฟล์อื่นนำไปใช้ร่วมกัน โดยใช้ DATABASE_URL ของ eventhub
import 'dotenv/config';
import pg from 'pg';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from './generated/prisma/index.js';
import { identityQuery, loadHostedRuntime, verifyHostedIdentity } from './hosted-demo/config.js';

if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL is missing');
}

export const hostedRuntime = loadHostedRuntime();
const options = { connectionString: hostedRuntime?.connectionString ?? process.env.DATABASE_URL, connectionTimeoutMillis: 5000 };
const adapter = hostedRuntime ? new PrismaPg(new pg.Pool({
    ...options,
    max: 4,
    onConnect: async client => verifyHostedIdentity((await client.query(identityQuery)).rows, hostedRuntime),
}), { disposeExternalPool: true }) : new PrismaPg(options);

export const prisma = new PrismaClient({ adapter });