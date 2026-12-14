import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';
import { z } from 'zod';
import { BRAND, normalizeEgyptianPhone } from '@3allmoda/shared';

/* Load server/.env (real environment variables always win). */
const envFile = fileURLToPath(new URL('../../.env', import.meta.url));
if (process.env.NODE_ENV !== 'test' && existsSync(envFile)) {
  for (const [key, value] of Object.entries(parseEnv(readFileSync(envFile, 'utf8')))) {
    process.env[key] ??= value;
  }
}

const bool = z.enum(['true', 'false', '1', '0']).transform((v) => v === 'true' || v === '1');
const list = z.string().transform((v) => v.split(',').map((item) => item.trim()).filter(Boolean));

const schema = z
  .object({
    NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
    PORT: z.coerce.number().int().positive().default(5000),
    LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),

    MONGODB_URI: z.string({ error: 'is required (MongoDB connection string)' }).min(1),
    /** Connections each server process keeps open. Serverless (Vercel) runs many small instances → keep it low. */
    MONGODB_MAX_POOL: z.coerce
      .number()
      .int()
      .min(1)
      .max(500)
      .default(process.env.VERCEL ? 10 : 50),

    CORS_ORIGINS: list.default(['http://localhost:5173', 'http://localhost:5174']),

    /** Server-side keys for the session tokens (customers / team). Changing one signs everybody of that kind out. */
    JWT_CUSTOMER_SECRET: z.string({ error: 'is required — run "npm run setup"' }).min(32, 'must be at least 32 characters'),
    JWT_ADMIN_SECRET: z.string({ error: 'is required — run "npm run setup"' }).min(32, 'must be at least 32 characters'),
    /** Customers stay signed in: each day they use the site, their session moves this many days forward (browsers allow up to 400). */
    CUSTOMER_SESSION_DAYS: z.coerce.number().int().min(1).max(400).default(365),
    /** Team sessions end this many hours after login. */
    ADMIN_SESSION_HOURS: z.coerce.number().int().min(1).max(72).default(12),

    COOKIE_SECURE: bool.optional(),
    COOKIE_SAMESITE: z.enum(['strict', 'lax', 'none']).default('lax'),
    COOKIE_DOMAIN: z.string().optional(),
    /** Proxies in front of the API (Vercel = 1) — needed to see each visitor's real IP for the rate limits. */
    TRUST_PROXY: z.coerce
      .number()
      .int()
      .min(0)
      .default(process.env.VERCEL ? 1 : 0),
    /**
     * Read the visitor's city / country from the CDN's headers (x-vercel-ip-*). On by default on Vercel, whose edge sets
     * them; anywhere else anyone could type them, so leave it off unless your own proxy sets them.
     */
    TRUST_GEO_HEADERS: bool.optional(),

    CLOUDINARY_URL: z
      .string()
      .regex(/^cloudinary:\/\/[^:@\s]+:[^@\s]+@[^\s/]+$/, 'must look like cloudinary://API_KEY:API_SECRET@CLOUD_NAME')
      .optional(),
    CLOUDINARY_CLOUD_NAME: z.string().trim().optional(),
    CLOUDINARY_API_KEY: z.string().trim().optional(),
    CLOUDINARY_API_SECRET: z.string().trim().optional(),
    CLOUDINARY_FOLDER: z.string().default('3allmodashein'),

    /** Customer-service WhatsApp number shown on the websites (optional). */
    SUPPORT_WHATSAPP: z
      .string()
      .refine((value) => normalizeEgyptianPhone(value) !== null, 'must be an Egyptian mobile number, e.g. 01012345678')
      .transform(normalizeEgyptianPhone)
      .optional(),
    SUPPORT_INSTAGRAM: z.url('must be a full https:// link').default(BRAND.instagram),

    /**
     * «تسعير شي إن» (services/shein): the key of the SHEIN scraper API (omkar.cloud → API Key). Without it the page
     * says the service is not connected; nothing else depends on it.
     */
    SHEIN_API_KEY: z.string().trim().min(8, 'looks too short — copy the whole key from omkar.cloud').optional(),
    SHEIN_API_URL: z.url('must be a full https:// address').default('https://shein-scraper.omkar.cloud'),
  })
  .transform((value) => {
    // CLOUDINARY_URL (copied from the Cloudinary dashboard) fills the three separate keys.
    if (!value.CLOUDINARY_URL) return value;
    const [, key, secret, cloud] = value.CLOUDINARY_URL.match(/^cloudinary:\/\/([^:]+):([^@]+)@(.+)$/);
    return {
      ...value,
      CLOUDINARY_API_KEY: value.CLOUDINARY_API_KEY ?? key,
      CLOUDINARY_API_SECRET: value.CLOUDINARY_API_SECRET ?? secret,
      CLOUDINARY_CLOUD_NAME: value.CLOUDINARY_CLOUD_NAME ?? cloud,
    };
  })
  .superRefine((value, ctx) => {
    if (value.JWT_CUSTOMER_SECRET === value.JWT_ADMIN_SECRET) {
      ctx.addIssue({ code: 'custom', path: ['JWT_ADMIN_SECRET'], message: 'must be different from JWT_CUSTOMER_SECRET' });
    }
    if (value.NODE_ENV === 'production') {
      for (const key of ['CLOUDINARY_CLOUD_NAME', 'CLOUDINARY_API_KEY', 'CLOUDINARY_API_SECRET']) {
        if (!value[key]) ctx.addIssue({ code: 'custom', path: [key], message: 'is required in production' });
      }
    }
    if (value.COOKIE_SAMESITE === 'none' && value.COOKIE_SECURE === false) {
      ctx.addIssue({ code: 'custom', path: ['COOKIE_SECURE'], message: 'must be true when COOKIE_SAMESITE=none' });
    }
  });

/* Empty strings in .env mean "not set". */
const raw = Object.fromEntries(Object.entries(process.env).map(([key, value]) => [key, value === '' ? undefined : value]));
const parsed = schema.safeParse(raw);

if (!parsed.success) {
  const lines = parsed.error.issues.map((issue) => `   • ${issue.path.join('.')}: ${issue.message}`);
  console.error(`\n❌ Invalid environment configuration (server/.env):\n${lines.join('\n')}\n`);
  console.error('   Run "npm run setup" to create server/.env, then fill in MONGODB_URI and the Cloudinary keys.\n');
  process.exit(1);
}

const data = parsed.data;

/**
 * Mistakes that should not stop the server but must be fixed — logged at start-up
 * and shown to the owner on the dashboard.
 */
const cloudinaryHint =
  data.CLOUDINARY_CLOUD_NAME?.toLowerCase() === 'root'
    ? 'CLOUDINARY_CLOUD_NAME is "Root" — that is the name of the API key, not the cloud name. Copy "Cloud name" from the top of the Cloudinary dashboard, or paste the whole CLOUDINARY_URL.'
    : null;

export const env = Object.freeze({
  ...data,
  isProd: data.NODE_ENV === 'production',
  isTest: data.NODE_ENV === 'test',
  /** Running on Vercel — its edge sets trustworthy visitor headers (IP, city, country). */
  isVercel: Boolean(process.env.VERCEL),
  /** The visitor's city / country headers can be believed (see TRUST_GEO_HEADERS). */
  trustGeoHeaders: data.TRUST_GEO_HEADERS ?? Boolean(process.env.VERCEL),
  /** Session cookies only travel over HTTPS (on by default in production). */
  cookieSecure: data.COOKIE_SECURE ?? data.NODE_ENV === 'production',
  cloudinaryEnabled: Boolean(data.CLOUDINARY_CLOUD_NAME && data.CLOUDINARY_API_KEY && data.CLOUDINARY_API_SECRET),
  cloudinaryHint,
  sheinEnabled: Boolean(data.SHEIN_API_KEY),
});
