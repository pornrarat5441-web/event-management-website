export function reservationWorkerConfig(env = process.env) {
    function bounded(name, fallback, min, max) {
        const value = env[name] === undefined ? fallback : Number(env[name]);
        if (!Number.isInteger(value) || value < min || value > max) throw new Error(`Invalid ${name}`);
        return value;
    }

    return {
        enabled: env.RESERVATION_WORKER_ENABLED !== 'false',
        intervalMs: bounded('RESERVATION_SWEEP_INTERVAL_MS', 30_000, 100, 3_600_000),
        batchSize: bounded('RESERVATION_SWEEP_BATCH_SIZE', 25, 1, 250),
    };
}

export function createReservationWorker({ sweep, intervalMs = 30_000, logger = console, name = 'reservation' }) {
    let active;
    let timer;
    let running = false;
    let lastSuccessAt = null;
    let lastSweepHealthy;

    function runOnce() {
        if (active) return active;
        const start = Date.now();
        active = Promise.resolve().then(sweep).then(stats => {
            lastSweepHealthy = !stats.failed && !stats.discoveryFailures;
            if (lastSweepHealthy) lastSuccessAt = new Date().toISOString();
            logger.info(JSON.stringify({
                event: `${name}_sweep`, outcome: 'complete', ...stats,
                durationMs: Date.now() - start, lastSuccessAt,
            }));
            return stats;
        }).catch(() => {
            lastSweepHealthy = false;
            logger.error(JSON.stringify({ event: `${name}_sweep`, outcome: 'failed', durationMs: Date.now() - start }));
            return null;
        }).finally(() => { active = undefined; });
        return active;
    }

    async function tick() {
        await runOnce();
        if (running) timer = setTimeout(tick, intervalMs);
    }

    function start() {
        if (running) return;
        running = true;
        logger.info(JSON.stringify({ event: `${name}_worker_start`, intervalMs }));
        void tick();
    }

    async function stop() {
        running = false;
        clearTimeout(timer);
        await active;
    }

    function status() {
        if (!running) return 'stopped';
        if (lastSweepHealthy === undefined) return 'starting';
        return lastSweepHealthy ? 'healthy' : 'degraded';
    }

    return { runOnce, start, stop, status };
}
