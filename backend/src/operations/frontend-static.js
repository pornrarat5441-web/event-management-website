import express from 'express';
import { basename, extname, join, sep } from 'node:path';

export function mountFrontend(app, directory) {
    app.use(express.static(directory, {
        index: false,
        redirect: false,
        setHeaders(res, file) {
            const name = basename(file);
            if (name === 'index.html') res.setHeader('Cache-Control', 'no-store');
            else if (file.startsWith(join(directory, 'assets') + sep) && /-[\w-]{8,}\.[^.]+$/.test(name)) {
                res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
            }
        },
    }));

    app.use((req, res, next) => {
        const navigation = req.path === '/' || /(?:^|,)\s*text\/html\b/i.test(req.get('accept') ?? '');
        if (!['GET', 'HEAD'].includes(req.method) || !req.accepts('html') || !navigation
            || extname(req.path) || /^\/assets(?:\/|$)/i.test(req.path)) return next();
        res.setHeader('Cache-Control', 'no-store');
        res.sendFile(join(directory, 'index.html'));
    });
}
