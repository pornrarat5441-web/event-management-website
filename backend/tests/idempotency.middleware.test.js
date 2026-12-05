import {
    describe,
    it,
    expect,
    vi,
} from 'vitest';

import {
    requireIdempotencyKey,
} from '../src/middleware/require-idempotency-key.js';


describe('Idempotency Middleware', () => {

    it('accepts a valid UUID', () => {

        const key =
            '550e8400-e29b-41d4-a716-446655440000';

        const req = {
            get: vi.fn(() => key),
        };

        const next = vi.fn();

        requireIdempotencyKey(req, {}, next);

        expect(req.idempotencyKey).toBe(key);

        expect(next).toHaveBeenCalledTimes(1);

    });


    it('normalizes uppercase UUIDs', () => {

        const key =
            '550E8400-E29B-41D4-A716-446655440000';

        const req = {
            get: vi.fn(() => key),
        };

        const next = vi.fn();

        requireIdempotencyKey(req, {}, next);

        expect(req.idempotencyKey).toBe(
            key.toLowerCase(),
        );

    });


    it('rejects a missing key', () => {

        const req = {
            get: vi.fn(() => undefined),
        };

        const next = vi.fn();

        expect(() =>
            requireIdempotencyKey(req, {}, next),
        ).toThrow();

        expect(next).not.toHaveBeenCalled();

    });


    it('rejects an invalid UUID', () => {

        const req = {
            get: vi.fn(() => 'invalid-key'),
        };

        const next = vi.fn();

        expect(() =>
            requireIdempotencyKey(req, {}, next),
        ).toThrow();

        expect(next).not.toHaveBeenCalled();

    });

});