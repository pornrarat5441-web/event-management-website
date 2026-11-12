import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { prisma } from './prisma.js';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { rateLimit } from 'express-rate-limit';

const app = express();
const port = Number(process.env.PORT || 3000);

const isProduction = process.env.NODE_ENV === 'production';

app.use(helmet({
    contentSecurityPolicy: {
        directives: {
            upgradeInsecureRequests: isProduction ? [] : null,
        },
    },
    strictTransportSecurity: isProduction ? undefined : false,
}));

app.use(cors({
    origin: process.env.FRONTEND_URL || 'http://localhost:5173',
    credentials: true,
}));

app.use('/api', rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 300,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: {
        status: 'error',
        message: 'ส่งคำขอมากเกินไป กรุณาลองใหม่ภายหลัง',
    },
}));

app.use(express.json({ limit: '100kb' }));
app.use(cookieParser());

app.get('/', (req, res) => {
    res.send('EventHub Backend is running');
});

app.get('/api/health', (req, res) => {
    res.json({
        status: 'ok',
        message: 'EventHub API is running',
    });
});

app.get('/api/health/db', async (req, res) => {
    try {
        await prisma.$queryRaw`SELECT 1`;
        res.json({
            status: 'ok',
            database: 'connected',
        });
    } catch (error) {
        console.error('Database health check failed:', error);

        res.status(503).json({
            status: 'error',
            database: 'unavailable',
        });
    } // เส้นทางนี้ลองส่ง SELECT 1 ไปยังฐานข้อมูล เพื่อเช็กว่าเชื่อมต่อและสั่ง SQL ได้จริง โดยไม่เพิ่มหรือแก้ข้อมูล
});

app.listen(port, 'localhost', () => {
    console.log(`EventHub API: http://localhost:${port}`);
});