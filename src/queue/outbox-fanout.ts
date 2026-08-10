import type { Redis } from "ioredis";

/** Redis pub/sub channel for domain events (WS fan-out). */
export const DOMAIN_EVENTS_CHANNEL = "eventflow:domain-events";

export const OUTBOX_MAX_ATTEMPTS = 10;

export type DomainEventMessage = {
  id: string;
  eventType: string;
  aggregateType: string;
  aggregateId: string;
  payload: unknown;
  createdAt: string;
};

export type OutboxFanoutRow = {
  id: string;
  eventType: string;
  aggregateType: string;
  aggregateId: string;
  payloadJson: unknown;
  createdAt: Date;
  attempts: number;
};

export type OutboxFanoutStore = {
  markPublished(id: string): Promise<void>;
  markRetry(id: string, attempts: number, lastError: string, availableAt: Date): Promise<void>;
  markFailed(id: string, attempts: number, lastError: string): Promise<void>;
};

export function outboxBackoffSeconds(attempts: number): number {
  return Math.min(attempts * 2, 60);
}

export function toDomainEventMessage(event: OutboxFanoutRow): DomainEventMessage {
  return {
    id: event.id,
    eventType: event.eventType,
    aggregateType: event.aggregateType,
    aggregateId: event.aggregateId,
    payload: event.payloadJson,
    createdAt: event.createdAt.toISOString(),
  };
}

export async function publishDomainEvent(
  redis: Redis,
  message: DomainEventMessage,
): Promise<void> {
  await redis.publish(DOMAIN_EVENTS_CHANNEL, JSON.stringify(message));
}

/**
 * Publish each pending outbox row to Redis; update status via store.
 * Returns the number of successfully published events.
 */
export async function fanoutOutboxEvents(
  redis: Redis,
  events: OutboxFanoutRow[],
  store: OutboxFanoutStore,
): Promise<number> {
  let published = 0;

  for (const event of events) {
    const nextAttempts = event.attempts + 1;
    try {
      await publishDomainEvent(redis, toDomainEventMessage(event));
      await store.markPublished(event.id);
      published += 1;
    } catch (error) {
      const lastError = error instanceof Error ? error.message : String(error);
      if (nextAttempts >= OUTBOX_MAX_ATTEMPTS) {
        await store.markFailed(event.id, nextAttempts, lastError);
      } else {
        const availableAt = new Date(
          Date.now() + outboxBackoffSeconds(nextAttempts) * 1000,
        );
        await store.markRetry(event.id, nextAttempts, lastError, availableAt);
      }
    }
  }

  return published;
}
