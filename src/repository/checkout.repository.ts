import type { Prisma, PrismaClient } from "../db/client.js";
import { AppError, ErrorCodes, createId, IdPrefixes } from "../lib/index.js";
import type {
  OrderDetail,
  OrderEntity,
  OrderWithItems,
  PaymentEntity,
  PaymentWebhookEntity,
} from "../entities/checkout.entity.js";

type Tx = Prisma.TransactionClient;

export class CheckoutRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async createOrderFromReservation(input: {
    orderId: string;
    paymentId: string;
    userId: string;
    reservationId: string;
    idempotencyKey: string;
  }): Promise<OrderWithItems> {
    return this.prisma.$transaction(async (tx: Tx) => {
      const reservation = await tx.reservation.findUnique({
        where: { id: input.reservationId },
        include: { items: true, order: true },
      });

      if (!reservation || reservation.userId !== input.userId) {
        throw AppError.notFound(
          ErrorCodes.RESERVATION_NOT_FOUND,
          "Reserva não encontrada.",
        );
      }
      if (reservation.status !== "ACTIVE") {
        throw AppError.unprocessable(
          ErrorCodes.RESERVATION_INVALID_STATE,
          "Reserva não está ativa.",
        );
      }
      if (reservation.expiresAt.getTime() <= Date.now()) {
        throw AppError.unprocessable(
          ErrorCodes.RESERVATION_EXPIRED,
          "Reserva expirada.",
        );
      }
      if (reservation.order) {
        throw AppError.conflict(ErrorCodes.CONFLICT, "Reserva já possui pedido.");
      }

      await tx.reservation.update({
        where: { id: reservation.id },
        data: { status: "CONFIRMED", confirmedAt: new Date() },
      });

      const created = await tx.order.create({
        data: {
          id: input.orderId,
          eventId: reservation.eventId,
          userId: input.userId,
          reservationId: reservation.id,
          status: "PAYMENT_PENDING",
          totalCents: reservation.totalCents,
          idempotencyKey: input.idempotencyKey,
          items: {
            create: reservation.items.map((item) => ({
              id: createId(IdPrefixes.orderItem),
              offerId: item.offerId,
              quantity: item.quantity,
              unitPriceCents: item.unitPriceCents,
            })),
          },
        },
        include: { items: true },
      });

      await tx.payment.create({
        data: {
          id: input.paymentId,
          orderId: input.orderId,
          status: "PENDING",
          amountCents: reservation.totalCents,
          idempotencyKey: `pay:${input.idempotencyKey}`,
          providerPaymentId: `fake_${input.paymentId}`,
        },
      });

      return created;
    });
  }

  async findPaymentById(paymentId: string): Promise<PaymentEntity | null> {
    return this.prisma.payment.findUnique({ where: { id: paymentId } });
  }

  async findPaymentByIdOrThrow(paymentId: string): Promise<PaymentEntity> {
    return this.prisma.payment.findUniqueOrThrow({ where: { id: paymentId } });
  }

  async createPaymentWebhook(input: {
    id: string;
    paymentId: string;
    providerEventId: string;
    payloadJson: unknown;
    signature: string;
  }): Promise<PaymentWebhookEntity> {
    return this.prisma.paymentWebhook.create({
      data: {
        id: input.id,
        paymentId: input.paymentId,
        providerEventId: input.providerEventId,
        payloadJson: input.payloadJson as Prisma.InputJsonValue,
        signature: input.signature,
      },
    });
  }

  async findWebhookById(webhookId: string): Promise<PaymentWebhookEntity | null> {
    return this.prisma.paymentWebhook.findUnique({ where: { id: webhookId } });
  }

  async processWebhookOutcome(input: {
    webhookId: string;
    paymentId: string;
    status: "APPROVED" | "FAILED";
  }): Promise<"APPROVED" | "FAILED" | "ALREADY_PROCESSED"> {
    return this.prisma.$transaction(async (tx: Tx) => {
      const payment = await tx.payment.findUnique({
        where: { id: input.paymentId },
        include: {
          order: { include: { items: true, reservation: { include: { items: true } } } },
        },
      });
      if (!payment) {
        throw AppError.notFound(ErrorCodes.PAYMENT_NOT_FOUND, "Pagamento não encontrado.");
      }

      if (payment.status === "APPROVED" || payment.status === "FAILED") {
        await tx.paymentWebhook.update({
          where: { id: input.webhookId },
          data: { processedAt: new Date() },
        });
        return "ALREADY_PROCESSED" as const;
      }

      if (input.status === "APPROVED") {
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
        where: { id: input.webhookId },
        data: { processedAt: new Date() },
      });

      return input.status;
    });
  }

  async findOrderForUser(
    orderId: string,
    userId: string,
  ): Promise<OrderDetail | null> {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: { items: true, payment: true, tickets: true },
    });
    if (!order || order.userId !== userId) {
      return null;
    }
    return order;
  }

  async listOrdersForUser(userId: string) {
    return this.prisma.order.findMany({
      where: { userId },
      include: {
        payment: true,
        event: { select: { id: true, title: true, slug: true, startsAt: true } },
        items: true,
        tickets: { select: { id: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 50,
    });
  }
}
