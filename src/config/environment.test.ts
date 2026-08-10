import { describe, expect, it } from "vitest";
import { parseApiEnvironment, parseWorkerEnvironment } from "./environment.js";

const baseApi = {
  DATABASE_URL: "postgresql://eventflow:eventflow_dev@localhost:5437/eventflow",
  REDIS_URL: "redis://localhost:6382",
  JWT_SECRET: "abcdefghijklmnopqrstuvwxyz012345",
  PAYMENT_WEBHOOK_SECRET: "abcdefghijklmnopqrstuvwxyz012345",
};

describe("parseApiEnvironment", () => {
  it("applies defaults for local development", () => {
    const env = parseApiEnvironment(baseApi);
    expect(env.API_PORT).toBe(3001);
    expect(env.WEB_ORIGINS).toEqual(["http://localhost:5174"]);
    expect(env.BULLMQ_PREFIX).toBe("eventflow");
  });

  it("rejects short secrets", () => {
    expect(() =>
      parseApiEnvironment({
        ...baseApi,
        JWT_SECRET: "short",
      }),
    ).toThrow();
  });
});

describe("parseWorkerEnvironment", () => {
  it("parses worker settings", () => {
    const env = parseWorkerEnvironment({
      DATABASE_URL: baseApi.DATABASE_URL,
      REDIS_URL: baseApi.REDIS_URL,
      PAYMENT_WEBHOOK_SECRET: baseApi.PAYMENT_WEBHOOK_SECRET,
      WORKER_ID: "worker-1",
    });
    expect(env.WORKER_ID).toBe("worker-1");
  });
});
