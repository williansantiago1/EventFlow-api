import { createHmac, createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { Worker, type Job } from "bullmq";
import type { PrismaClient } from "../db/client.js";
import {
  QueueNames,
  fanoutOutboxEvents,
  type EventFlowQueues,
  type PaymentWebhookJob,
  type ReservationExpirationJob,
  type TicketIssuanceJob,
  type OutboxPublisherJob,
  type OutboxFanoutStore,
  type Redis,
} from "../queue/index.js";
import { createId, IdPrefixes, stableStringify } from "../lib/index.js";

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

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

export class WorkerRuntime {
  private workers: Worker[] = [];
  private readonly outboxStore: OutboxFanoutStore;

  constructor(
    private readonly prisma: PrismaClient,
    private readonly connection: Redis,
    private readonly queues: EventFlowQueues,
    private readonly prefix: string,
    private readonly webhookSecret: string,
  ) {
    this.outboxStore = createOutboxStore(prisma);
  }

  start(): void {
    this.workers = [
      new Worker<ReservationExpirationJob>(
        QueueNames.reservationExpiration,
        async (job) => this.expireReservation(job),
        { connection: this.connection, prefix: this.prefix },
      ),
      new Worker<PaymentWebhookJob>(
        QueueNames.paymentWebhook,
        async (job) => this.processPaymentWebhook(job),
        { connection: this.connection, prefix: this.prefix },
      ),
      new Worker<TicketIssuanceJob>(
        QueueNames.ticketIssuance,
        async (job) => this.issueTickets(job),
        { connection: this.connection, prefix: this.prefix },
      ),
      new Worker<OutboxPublisherJob>(
        QueueNames.outboxPublisher,
        async (job) => this.publishOutbox(job),
        { connection: this.connection, prefix: this.prefix },
      ),
    ];

    for (const worker of this.workers) {
      worker.on("failed", async (job, error) => {
        await this.prisma.failedJob.create({
          data: {
            id: createId(IdPrefixes.failedJob),
            queueName: worker.name,
            jobId: job?.id,
            jobName: job?.name ?? "unknown",
            payloadJson: (job?.data as object) ?? {},
            errorMessage: error.message,
            attempts: job?.attemptsMade ?? 0,
          },
        });
      });
    }
  }

  async stop(): Promise<void> {
    await Promise.all(this.workers.map((worker) => worker.close()));
    this.workers = [];
  }

  private signPayload(rawBody: string): string {
    return createHmac("sha256", this.webhookSecret).update(rawBody).digest("hex");
  }

  private verifySignature(rawBody: string, signature: string): boolean {
    const expected = this.signPayload(rawBody);
    const a = Buffer.from(expected);
    const b = Buffer.from(signature);
    if (a.length !== b.length) {
      return false;
    }
    return timingSafeEqual(a, b);
  }

  private async expireReservation(job: Job<ReservationExpirationJob>): Promise<void> {
    const { reservationId } = job.data;
    await this.prisma.$transaction(async (tx) => {
      const reservation = await tx.reservation.findUnique({
        where: { id: reservationId },
        include: { items: true },
      });
      if (!reservation || reservation.status !== "ACTIVE") {
        return;
      }

      for (const item of reservation.items) {
        await tx.$executeRaw`
          UPDATE inventory
          SET reserved = reserved - ${item.quantity},
              version = version + 1,
              "updatedAt" = NOW()
          WHERE "offerId" = ${item.offerId}
            AND reserved >= ${item.quantity}
        `;
      }

      await tx.reservation.update({
        where: { id: reservationId },
        data: { status: "EXPIRED", expiredAt: new Date() },
      });
    });
  }

  private async processPaymentWebhook(job: Job<PaymentWebhookJob>): Promise<void> {
    const webhook = await this.prisma.paymentWebhook.findUnique({
      where: { id: job.data.webhookId },
    });
    if (!webhook || webhook.processedAt) {
      return;
    }

    const raw = stableStringify(webhook.payloadJson);
    if (!this.verifySignature(raw, webhook.signature)) {
      throw new Error("Assinatura de webhook inválida.");
    }

    const payload = webhook.payloadJson as {
      paymentId: string;
      status: "APPROVED" | "FAILED";
    };

    await this.prisma.$transaction(async (tx) => {
      const payment = await tx.payment.findUnique({
        where: { id: payload.paymentId },
        include: {
          order: {
            include: {
              reservation: { include: { items: true } },
            },
          },
        },
      });
      if (!payment) {
        return;
      }
      if (payment.status === "APPROVED" || payment.status === "FAILED") {
        await tx.paymentWebhook.update({
          where: { id: webhook.id },
          data: { processedAt: new Date() },
        });
        return;
      }

      if (payload.status === "APPROVED") {
        for (const item of payment.order.reservation.items) {
          await tx.$executeRaw`
            UPDATE inventory
            SET reserved = reserved - ${item.quantity},
                sold = sold + ${item.quantity},
                version = version + 1,
                "updatedAt" = NOW()
            WHERE "offerId" = ${item.offerId}
              AND reserved >= ${item.quantity}
          `;
        }
        await tx.payment.update({
          where: { id: payment.id },
          data: { status: "APPROVED", approvedAt: new Date() },
        });
        await tx.order.update({
          where: { id: payment.orderId },
          data: { status: "PAID", paidAt: new Date() },
        });
        await tx.outboxEvent.create({
          data: {
            id: createId(IdPrefixes.outbox),
            aggregateType: "order",
            aggregateId: payment.orderId,
            eventType: "order.paid",
            payloadJson: { orderId: payment.orderId },
          },
        });
      } else {
        await tx.payment.update({
          where: { id: payment.id },
          data: { status: "FAILED", failedAt: new Date() },
        });
        await tx.order.update({
          where: { id: payment.orderId },
          data: { status: "PAYMENT_FAILED" },
        });
      }

      await tx.paymentWebhook.update({
        where: { id: webhook.id },
        data: { processedAt: new Date() },
      });
    });

    if (payload.status === "APPROVED") {
      const payment = await this.prisma.payment.findUnique({
        where: { id: payload.paymentId },
      });
      if (payment) {
        await this.queues.ticketIssuance.add(
          "issue",
          { orderId: payment.orderId },
          { jobId: `ticket-issue-${payment.orderId}` },
        );
      }
    }
  }

  private async issueTickets(job: Job<TicketIssuanceJob>): Promise<void> {
    const order = await this.prisma.order.findUnique({
      where: { id: job.data.orderId },
      include: { items: true, user: true, tickets: true },
    });
    if (!order || order.status !== "PAID" || order.tickets.length > 0) {
      return;
    }

    await this.prisma.$transaction(async (tx) => {
      for (const item of order.items) {
        for (let i = 0; i < item.quantity; i += 1) {
          const rawToken = randomBytes(24).toString("base64url");
          await tx.ticket.create({
            data: {
              id: createId(IdPrefixes.ticket),
              orderId: order.id,
              eventId: order.eventId,
              offerId: item.offerId,
              userId: order.userId,
              holderName: order.user.name,
              holderEmail: order.user.email,
              qrToken: {
                create: {
                  id: createId(IdPrefixes.ticketQr),
                  tokenHash: hashToken(rawToken),
                  tokenEncrypted: rawToken,
                },
              },
            },
          });
        }
      }

      await tx.outboxEvent.create({
        data: {
          id: createId(IdPrefixes.outbox),
          aggregateType: "tickets",
          aggregateId: order.id,
          eventType: "tickets.issued",
          payloadJson: { orderId: order.id, eventId: order.eventId },
        },
      });
    });
  }

  private async publishOutbox(job: Job<OutboxPublisherJob>): Promise<void> {
    const batchSize = job.data.batchSize ?? 50;
    const pending = await this.prisma.outboxEvent.findMany({
      where: { status: "PENDING", availableAt: { lte: new Date() } },
      orderBy: { createdAt: "asc" },
      take: batchSize,
    });

    await fanoutOutboxEvents(this.connection, pending, this.outboxStore);
  }
}
