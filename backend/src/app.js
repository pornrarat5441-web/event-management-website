import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { rateLimit } from 'express-rate-limit';

export function createApp({
    checkDatabase,
    apiLimit = 300,
    frontendUrl = 'http://localhost:5173',
    isProduction = false,
}) {
    const app = express();

    app.use(helmet({
        contentSecurityPolicy: {
            directives: {
                upgradeInsecureRequests: isProduction ? [] : null,
            },
        },
        strictTransportSecurity: isProduction ? undefined : false,
    }));

    app.use(cors({
        origin: frontendUrl,
        credentials: true,
    }));

    app.use('/api', rateLimit({
        windowMs: 15 * 60 * 1000,
        limit: apiLimit,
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
            await checkDatabase();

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
        }
    });

    return app;
}