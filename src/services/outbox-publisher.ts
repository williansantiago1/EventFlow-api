import type { PrismaClient } from "../db/client.js";
import {
  fanoutOutboxEvents,
  type OutboxFanoutStore,
  type Redis,
} from "../queue/index.js";

function createOutboxStore(prisma: PrismaClient): OutboxFanoutStore {
  return {
    async markPublished(id) {
      await prisma.outboxEvent.update({
        where: { id },
        data: {
          status: "PUBLISHED",
          publishedAt: new Date(),
          attempts: { increment: 1 },
          lastError: null,
        },
      });
    },
    async markRetry(id, attempts, lastError, availableAt) {
      await prisma.outboxEvent.update({
        where: { id },
        data: {
          status: "PENDING",
          attempts,
          lastError,
          availableAt,
        },
      });
    },
    async markFailed(id, attempts, lastError) {
      await prisma.outboxEvent.update({
        where: { id },
        data: {
          status: "FAILED",
          attempts,
          lastError,
        },
      });
    },
  };
}

/**
 * Publishes pending outbox rows to Redis (`eventflow:domain-events`)
 * and marks them PUBLISHED (or retries / FAILED on error).
 */
export class OutboxPublisher {
  private readonly store: OutboxFanoutStore;

  constructor(
    private readonly prisma: PrismaClient,
    private readonly redis: Redis,
  ) {
    this.store = createOutboxStore(prisma);
  }

  async publishBatch(batchSize = 50): Promise<number> {
    const pending = await this.prisma.outboxEvent.findMany({
      where: {
        status: "PENDING",
        availableAt: { lte: new Date() },
      },
      orderBy: { createdAt: "asc" },
      take: batchSize,
    });

    return fanoutOutboxEvents(this.redis, pending, this.store);
  }
}
