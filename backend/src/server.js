import 'dotenv/config';
import { createApp } from './app.js';
import { prisma } from './prisma.js';

const port = Number(process.env.PORT || 3000);

const app = createApp({
    checkDatabase: () => prisma.$queryRaw`SELECT 1`,
    frontendUrl: process.env.FRONTEND_URL || 'http://localhost:5173',
    isProduction: process.env.NODE_ENV === 'production',
});

app.listen(port, 'localhost', () => {
    console.log(`EventHub API: http://localhost:${port}`);
});