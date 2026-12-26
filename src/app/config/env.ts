import { z } from 'zod';

const envSchema = z.object({
  VITE_API_MODE: z.enum(['mock', 'http']).default('mock'),
  VITE_API_BASE_URL: z.string().default('/v1'),
  VITE_API_TIMEOUT_MS: z.coerce.number().int().positive().default(15000),
  VITE_DEMO_MODE: z.enum(['true', 'false']).default('true'),
  VITE_ENABLE_DESIGN_SYSTEM: z.enum(['true', 'false']).default('true'),
  VITE_BASE_PATH: z.string().default('/'),
  VITE_MOCK_LATENCY: z.enum(['off', 'fast', 'realistic', 'slow']).default('realistic'),
  VITE_APP_VERSION: z.string().default('0.0.0'),
});

export type Env = z.infer<typeof envSchema>;

let cachedEnv: Env | null = null;

export function getEnv(): Env {
  if (cachedEnv) {
    return cachedEnv;
  }
  const rawEnv = {
    VITE_API_MODE: import.meta.env.VITE_API_MODE,
    VITE_API_BASE_URL: import.meta.env.VITE_API_BASE_URL,
    VITE_API_TIMEOUT_MS: import.meta.env.VITE_API_TIMEOUT_MS,
    VITE_DEMO_MODE: import.meta.env.VITE_DEMO_MODE,
    VITE_ENABLE_DESIGN_SYSTEM: import.meta.env.VITE_ENABLE_DESIGN_SYSTEM,
    VITE_BASE_PATH: import.meta.env.VITE_BASE_PATH,
    VITE_MOCK_LATENCY: import.meta.env.VITE_MOCK_LATENCY,
    VITE_APP_VERSION: import.meta.env.VITE_APP_VERSION,
  };
  const parsed = envSchema.safeParse(rawEnv);
  if (!parsed.success) {
    throw new Error(`Invalid environment configuration: ${parsed.error.message}`);
  }
  cachedEnv = parsed.data;
  return cachedEnv;
}
