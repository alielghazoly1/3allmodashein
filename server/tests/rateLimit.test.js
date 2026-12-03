import { describe, expect, it } from 'vitest';
import express from 'express';
import request from 'supertest';
import { rateLimit } from 'express-rate-limit';
import { RateLimitCounter } from '../src/models/RateLimitCounter.js';
import { MongoStore, counters } from '../src/services/rateLimitStore.js';
import { describeUserAgent } from '../src/core/userAgent.js';

describe('shared rate-limit counters (MongoDB — the same for every server instance)', () => {
  it('counts hits inside one window and starts a new window when it ends', async () => {
    const first = await counters.hit('k', 60_000);
    const second = await counters.hit('k', 60_000);
    expect([first.totalHits, second.totalHits]).toEqual([1, 2]);
    expect(second.resetTime.getTime()).toBe(first.resetTime.getTime());

    await RateLimitCounter.updateOne({ _id: 'k' }, { resetAt: new Date(Date.now() - 1) }); // the window ended
    expect(await counters.get('k')).toBeUndefined();
    expect((await counters.hit('k', 60_000)).totalHits).toBe(1);
  });

  it('never loses a hit when many requests arrive at the same moment', async () => {
    const results = await Promise.all(Array.from({ length: 25 }, () => counters.hit('burst', 60_000)));
    expect(results.map((r) => r.totalHits).sort((a, b) => a - b)).toEqual(Array.from({ length: 25 }, (_, i) => i + 1));
    expect((await counters.get('burst')).totalHits).toBe(25);
  });

  it('decrements and resets', async () => {
    await counters.hit('d', 60_000);
    await counters.hit('d', 60_000);
    await counters.decrement('d');
    expect((await counters.get('d')).totalHits).toBe(1);
    await counters.reset('d');
    expect(await counters.get('d')).toBeUndefined();
  });

  it('works as an express-rate-limit store', async () => {
    const app = express();
    app.use(rateLimit({ windowMs: 60_000, limit: 2, store: new MongoStore('test:'), standardHeaders: 'draft-8', legacyHeaders: false }));
    app.get('/', (_req, res) => res.send('ok'));

    expect((await request(app).get('/')).status).toBe(200);
    expect((await request(app).get('/')).status).toBe(200);
    const limited = await request(app).get('/');
    expect(limited.status).toBe(429);
    expect(Number(limited.headers['retry-after'])).toBeGreaterThan(0);
    expect(await RateLimitCounter.countDocuments({ _id: /^test:/ })).toBe(1);
  });
});

describe('device names in «الأجهزة المسجّل منها»', () => {
  const cases = [
    [
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
      { browser: 'Safari', os: 'iPhone', deviceType: 'mobile' },
    ],
    [
      'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
      { browser: 'Chrome', os: 'Android', deviceType: 'mobile' },
    ],
    [
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 345.0.0.32.97 (iPhone14,5; iOS 17_5; ar_EG; ar; scale=3.00; 1170x2532; 637437429)',
      { browser: 'Instagram', os: 'iPhone', deviceType: 'mobile' },
    ],
    [
      'Mozilla/5.0 (Linux; Android 14; SM-A546E Build/UP1A.231005.007; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.6778.39 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/490.0.0.48.81;]',
      { browser: 'Facebook', os: 'Android', deviceType: 'mobile' },
    ],
    [
      'Mozilla/5.0 (Linux; Android 14; SAMSUNG SM-A546E) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/26.0 Chrome/122.0.0.0 Mobile Safari/537.36',
      { browser: 'Samsung Internet', os: 'Android', deviceType: 'mobile' },
    ],
    [
      'Mozilla/5.0 (Linux; Android 13; SM-X200) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      { browser: 'Chrome', os: 'Android', deviceType: 'tablet' },
    ],
    [
      'Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1',
      { browser: 'Chrome', os: 'iPad', deviceType: 'tablet' },
    ],
    [
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0',
      { browser: 'Edge', os: 'Windows', deviceType: 'desktop' },
    ],
    [
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15',
      { browser: 'Safari', os: 'macOS', deviceType: 'desktop' },
    ],
    ['Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0', { browser: 'Firefox', os: 'Linux', deviceType: 'desktop' }],
    ['', { browser: null, os: null, deviceType: null }],
  ];

  const named = cases.map(([userAgent, expected]) => ({
    userAgent,
    expected,
    name: [expected.browser, expected.os, expected.deviceType].filter(Boolean).join(' · ') || 'unknown browser',
  }));

  it.each(named)('$name', ({ userAgent, expected }) => {
    expect(describeUserAgent(userAgent)).toEqual(expected);
  });
});
