import { Queue, type JobsOptions } from "bullmq";
import type { Redis } from "ioredis";
import { QueueNames, type QueueName } from "./names.js";

export type ReservationExpirationJob = {
  reservationId: string;
};

export type PaymentWebhookJob = {
  webhookId: string;
};

export type TicketIssuanceJob = {
  orderId: string;
};

export type OutboxPublisherJob = {
  batchSize?: number;
};

const defaultJobOptions: JobsOptions = {
  removeOnComplete: 1000,
  removeOnFail: 5000,
  attempts: 5,
  backoff: { type: "exponential", delay: 1000 },
};

export function createQueue<T>(
  name: QueueName,
  connection: Redis,
  prefix: string,
): Queue<T> {
  return new Queue<T>(name, {
    connection,
    prefix,
    defaultJobOptions,
  });
}

export function createEventFlowQueues(connection: Redis, prefix: string) {
  return {
    reservationExpiration: createQueue<ReservationExpirationJob>(
      QueueNames.reservationExpiration,
      connection,
      prefix,
    ),
    paymentWebhook: createQueue<PaymentWebhookJob>(
      QueueNames.paymentWebhook,
      connection,
      prefix,
    ),
    ticketIssuance: createQueue<TicketIssuanceJob>(
      QueueNames.ticketIssuance,
      connection,
      prefix,
    ),
    outboxPublisher: createQueue<OutboxPublisherJob>(
      QueueNames.outboxPublisher,
      connection,
      prefix,
    ),
  };
}

export type EventFlowQueues = ReturnType<typeof createEventFlowQueues>;
