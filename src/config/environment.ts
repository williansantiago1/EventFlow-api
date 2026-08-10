import { z } from "zod";

const nodeEnvironmentSchema = z
  .enum(["development", "test", "production"])
  .default("development");

const portSchema = z.coerce.number().int().min(1).max(65_535);
const urlSchema = z.string().min(1);
const positiveIntSchema = z.coerce.number().int().positive();
const boolStringSchema = z
  .enum(["true", "false"])
  .default("false")
  .transform((value) => value === "true");

const apiEnvironmentSchema = z.object({
  NODE_ENV: nodeEnvironmentSchema,
  API_HOST: z.string().trim().min(1).default("0.0.0.0"),
  API_PORT: portSchema.default(3001),
  WEB_ORIGINS: z
    .string()
    .default("http://localhost:5174")
    .transform((value) =>
      value
        .split(",")
        .map((origin) => origin.trim())
        .filter(Boolean),
    )
    .pipe(z.array(urlSchema).min(1)),
  DATABASE_URL: urlSchema,
  REDIS_URL: urlSchema,
  JWT_SECRET: z.string().min(32),
  JWT_ISSUER: z.string().trim().min(1).default("eventflow"),
  JWT_AUDIENCE: z.string().trim().min(1).default("eventflow-web"),
  ACCESS_TOKEN_TTL_SECONDS: positiveIntSchema.default(900),
  REFRESH_TOKEN_TTL_SECONDS: positiveIntSchema.default(2_592_000),
  COOKIE_SECURE: boolStringSchema,
  CSRF_COOKIE_NAME: z.string().trim().min(1).default("ef_csrf"),
  ACCESS_COOKIE_NAME: z.string().trim().min(1).default("ef_access"),
  REFRESH_COOKIE_NAME: z.string().trim().min(1).default("ef_refresh"),
  PAYMENT_WEBHOOK_SECRET: z.string().min(32),
  RESERVATION_TTL_SECONDS: positiveIntSchema.default(600),
  BULLMQ_PREFIX: z
    .string()
    .trim()
    .min(1)
    .max(64)
    .regex(/^[a-z][a-z0-9_-]*$/i)
    .default("eventflow"),
  LOG_MIN_LEVEL: z.enum(["DEBUG", "INFO", "WARN", "ERROR"]).default("INFO"),
  MINIO_ENDPOINT: urlSchema.optional(),
  MINIO_ACCESS_KEY: z.string().optional(),
  MINIO_SECRET_KEY: z.string().optional(),
  MINIO_BUCKET: z.string().optional(),
});

const workerEnvironmentSchema = z.object({
  NODE_ENV: nodeEnvironmentSchema,
  DATABASE_URL: urlSchema,
  REDIS_URL: urlSchema,
  BULLMQ_PREFIX: z
    .string()
    .trim()
    .min(1)
    .max(64)
    .regex(/^[a-z][a-z0-9_-]*$/i)
    .default("eventflow"),
  WORKER_ID: z.string().trim().min(1).default("worker-local-1"),
  PAYMENT_WEBHOOK_SECRET: z.string().min(32),
  RESERVATION_TTL_SECONDS: positiveIntSchema.default(600),
  LOG_MIN_LEVEL: z.enum(["DEBUG", "INFO", "WARN", "ERROR"]).default("INFO"),
});

const webEnvironmentSchema = z.object({
  VITE_API_URL: urlSchema.default("http://localhost:3001"),
});

export type ApiEnvironment = z.infer<typeof apiEnvironmentSchema>;
export type WorkerEnvironment = z.infer<typeof workerEnvironmentSchema>;
export type WebEnvironment = z.infer<typeof webEnvironmentSchema>;

export function parseApiEnvironment(
  env: NodeJS.ProcessEnv = process.env,
): ApiEnvironment {
  return apiEnvironmentSchema.parse(env);
}

export function parseWorkerEnvironment(
  env: NodeJS.ProcessEnv = process.env,
): WorkerEnvironment {
  return workerEnvironmentSchema.parse(env);
}

export function parseWebEnvironment(
  env: Record<string, string | undefined>,
): WebEnvironment {
  return webEnvironmentSchema.parse(env);
}

export {
  apiEnvironmentSchema,
  workerEnvironmentSchema,
  webEnvironmentSchema,
};
