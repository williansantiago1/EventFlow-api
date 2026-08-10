import { parseWorkerEnvironment } from "../config/index.js";
import { getPrismaClient } from "../db/client.js";
import { createEventFlowQueues, createRedisConnection } from "../queue/index.js";
import { loadDotEnv } from "../load-env.js";
import { WorkerRuntime } from "./runtime.js";

async function main(): Promise<void> {
  loadDotEnv();
  const env = parseWorkerEnvironment();
  const prisma = getPrismaClient(env.DATABASE_URL);
  const redis = createRedisConnection(env.REDIS_URL);
  const queues = createEventFlowQueues(redis, env.BULLMQ_PREFIX);

  const runtime = new WorkerRuntime(
    prisma,
    redis,
    queues,
    env.BULLMQ_PREFIX,
    env.PAYMENT_WEBHOOK_SECRET,
  );
  runtime.start();

  await queues.outboxPublisher.add(
    "tick",
    { batchSize: 50 },
    { repeat: { every: 5_000 }, jobId: "outbox-publisher-tick" },
  );

  console.log(`EventFlow worker started (${env.WORKER_ID})`);

  const shutdown = async () => {
    await runtime.stop();
    await Promise.all([
      queues.reservationExpiration.close(),
      queues.paymentWebhook.close(),
      queues.ticketIssuance.close(),
      queues.outboxPublisher.close(),
    ]);
    redis.disconnect();
    await prisma.$disconnect();
    process.exit(0);
  };

  process.on("SIGINT", () => void shutdown());
  process.on("SIGTERM", () => void shutdown());
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
