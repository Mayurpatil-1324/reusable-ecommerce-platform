import { z } from 'zod';

const booleanStringSchema = z
  .enum(['true', 'false', '1', '0'])
  .transform((v) => v === 'true' || v === '1');

export const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'staging', 'production']).default('development'),
    PORT: z.coerce.number().int().min(1).max(65535).default(4000),
    LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),

    CLIENT_ID: z
      .string()
      .trim()
      .min(2)
      .max(64)
      .regex(/^[a-z0-9-]+$/, 'CLIENT_ID must be lowercase alphanumeric with hyphens'),
    STORE_CONFIG_PATH: z.string().trim().min(1),

    MONGODB_URI: z
      .string()
      .trim()
      .refine(
        (v) => v.startsWith('mongodb://') || v.startsWith('mongodb+srv://'),
        'MONGODB_URI must start with mongodb:// or mongodb+srv://',
      ),
    MONGODB_DB_NAME: z
      .string()
      .trim()
      .min(1)
      .max(64)
      .regex(/^[a-zA-Z0-9_-]+$/, 'MONGODB_DB_NAME contains invalid characters')
      .optional(),

    CORS_ALLOWED_ORIGINS: z
      .string()
      .trim()
      .min(1)
      .transform((raw) =>
        raw
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
      )
      .refine((origins) => origins.length > 0, 'At least one CORS origin is required')
      .refine(
        (origins) => origins.every((o) => o !== '*'),
        'Wildcard "*" CORS origin is forbidden; specify explicit origins',
      )
      .refine(
        (origins) => origins.every((o) => /^https?:\/\//i.test(o)),
        'Every CORS origin must be an explicit http(s) URL',
      ),

    SESSION_COOKIE_NAME: z.string().trim().min(3).max(64).default('platform_session'),
    CSRF_COOKIE_NAME: z.string().trim().min(3).max(64).default('platform_csrf'),
    SESSION_TTL_HOURS: z.coerce.number().int().min(1).max(720).default(168),
    COOKIE_DOMAIN: z.string().trim().optional(),
    COOKIE_SECURE: booleanStringSchema.default(false),
    TRUST_PROXY: z.coerce.number().int().min(0).max(5).default(0),

    BODY_LIMIT: z.string().trim().default('100kb'),
    RATE_LIMIT_WINDOW_MS: z.coerce.number().int().min(1000).default(15 * 60 * 1000),
    RATE_LIMIT_MAX: z.coerce.number().int().min(1).default(300),
    AUTH_RATE_LIMIT_MAX: z.coerce.number().int().min(1).default(20),

    ALLOW_MOCK_PAYMENTS: booleanStringSchema.default(false),
    RAZORPAY_WEBHOOK_SECRET: z.string().trim().min(1).optional(),
    MOCK_WEBHOOK_SECRET: z.string().trim().min(1).optional(),
    AI_SERVICE_ENABLED: booleanStringSchema.default(false),
  })
  .superRefine((env, ctx) => {
    if (env.NODE_ENV === 'production' || env.NODE_ENV === 'staging') {
      if (!env.COOKIE_SECURE) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['COOKIE_SECURE'],
          message: 'COOKIE_SECURE must be true in staging/production',
        });
      }
      if (env.CORS_ALLOWED_ORIGINS.some((o) => !o.startsWith('https://'))) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['CORS_ALLOWED_ORIGINS'],
          message: 'All CORS origins must use https:// in staging/production',
        });
      }
    }
    if (env.NODE_ENV === 'production' && env.ALLOW_MOCK_PAYMENTS) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['ALLOW_MOCK_PAYMENTS'],
        message: 'ALLOW_MOCK_PAYMENTS must be false in production',
      });
    }
  });

export type AppEnv = z.infer<typeof envSchema>;

export function parseEnv(rawEnv: Record<string, string | undefined>): AppEnv {
  const result = envSchema.safeParse(rawEnv);
  if (!result.success) {
    const formatted = result.error.issues
      .map((i) => `${i.path.join('.') || 'env'}: ${i.message}`)
      .join('; ');
    throw new Error(`Invalid environment configuration: ${formatted}`);
  }
  return result.data;
}
