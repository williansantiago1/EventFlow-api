import { createHmac, timingSafeEqual } from "node:crypto";
import {
  AppError,
  ErrorCodes,
  createId,
  IdPrefixes,
  stableStringify,
} from "../lib/index.js";
import type { EventFlowQueues } from "../queue/index.js";
import type { IdempotencyStore } from "../platform/idempotency/idempotency-store.js";
import type { CheckoutRepository } from "../repository/checkout.repository.js";

export class CheckoutService {
  constructor(
    private readonly checkout: CheckoutRepository,
    private readonly queues: EventFlowQueues,
    private readonly idempotency: IdempotencyStore,
    private readonly webhookSecret: string,
  ) {}

  async createOrder(input: {
    userId: string;
    reservationId: string;
    idempotencyKey: string;
  }) {
    if (!input.idempotencyKey) {
      throw new AppError({
        code: ErrorCodes.IDEMPOTENCY_KEY_REQUIRED,
        message: "Header Idempotency-Key é obrigatório.",
        statusCode: 400,
      });
    }

    const requestHash = this.idempotency.hashPayload({
      reservationId: input.reservationId,
    });
    const scope = `order:${input.userId}`;
    const replay = await this.idempotency.beginOrReplay({
      scope,
      key: input.idempotencyKey,
      requestHash,
    });
    if (replay.kind === "replay") {
      return { replayed: true as const, statusCode: replay.statusCode, body: replay.body };
    }

    const orderId = createId(IdPrefixes.order);
    const paymentId = createId(IdPrefixes.payment);

    const order = await this.checkout.createOrderFromReservation({
      orderId,
      paymentId,
      userId: input.userId,
      reservationId: input.reservationId,
      idempotencyKey: input.idempotencyKey,
    });

    const body = {
      order: {
        id: order.id,
        eventId: order.eventId,
        status: order.status,
        totalCents: order.totalCents,
        currency: order.currency,
        paymentId,
        items: order.items,
      },
      payment: {
        id: paymentId,
        status: "PENDING",
        provider: "fake",
        simulate: {
          approveUrl: `/api/v1/payments/fake/${paymentId}/approve`,
          failUrl: `/api/v1/payments/fake/${paymentId}/fail`,
        },
      },
    };

    await this.idempotency.save({
      scope,
      key: input.idempotencyKey,
      requestHash,
      statusCode: 201,
      body,
    });

    return { replayed: false as const, statusCode: 201, body };
  }

  async simulateFakePayment(
    paymentId: string,
    outcome: "APPROVED" | "FAILED",
  ): Promise<{ webhookId: string }> {
    const payment = await this.checkout.findPaymentById(paymentId);
    if (!payment) {
      throw AppError.notFound(ErrorCodes.PAYMENT_NOT_FOUND, "Pagamento não encontrado.");
    }

    const providerEventId = `fake_evt_${paymentId}_${outcome.toLowerCase()}`;
    const payload = {
      providerEventId,
      paymentId,
      providerPaymentId: payment.providerPaymentId,
      status: outcome,
      amountCents: payment.amountCents,
    };
    const signature = this.signPayload(stableStringify(payload));
    const webhookId = createId(IdPrefixes.paymentWebhook);

    await this.checkout.createPaymentWebhook({
      id: webhookId,
      paymentId,
      providerEventId,
      payloadJson: payload,
      signature,
    });

    await this.queues.paymentWebhook.add(
      "process",
      { webhookId },
      { jobId: `payment-webhook-${providerEventId}` },
    );

    return { webhookId };
  }

  async processWebhook(webhookId: string): Promise<void> {
    const webhook = await this.checkout.findWebhookById(webhookId);
    if (!webhook || webhook.processedAt) {
      return;
    }

    const raw = stableStringify(webhook.payloadJson);
    if (!this.verifySignature(raw, webhook.signature)) {
      throw new AppError({
        code: ErrorCodes.PAYMENT_SIGNATURE_INVALID,
        message: "Assinatura de webhook inválida.",
        statusCode: 400,
      });
    }

    const payload = webhook.payloadJson as {
      paymentId: string;
      status: "APPROVED" | "FAILED";
    };

    const outcome = await this.checkout.processWebhookOutcome({
      webhookId,
      paymentId: payload.paymentId,
      status: payload.status,
    });

    if (outcome === "APPROVED") {
      const payment = await this.checkout.findPaymentByIdOrThrow(payload.paymentId);
      await this.queues.ticketIssuance.add(
        "issue",
        { orderId: payment.orderId },
        { jobId: `ticket-issue-${payment.orderId}` },
      );
    }
  }

  async getOrder(orderId: string, userId: string) {
    const order = await this.checkout.findOrderForUser(orderId, userId);
    if (!order) {
      throw AppError.notFound(ErrorCodes.ORDER_NOT_FOUND, "Pedido não encontrado.");
    }
    return order;
  }

  async listOrders(userId: string) {
    const orders = await this.checkout.listOrdersForUser(userId);
    return orders.map((order) => ({
      id: order.id,
      status: order.status,
      totalCents: order.totalCents,
      currency: order.currency,
      paidAt: order.paidAt,
      createdAt: order.createdAt,
      event: order.event,
      itemCount: order.items.reduce((sum, item) => sum + item.quantity, 0),
      ticketCount: order.tickets.length,
      payment: order.payment
        ? {
            id: order.payment.id,
            status: order.payment.status,
            provider: order.payment.provider,
          }
        : null,
    }));
  }

  signPayload(rawBody: string): string {
    return createHmac("sha256", this.webhookSecret).update(rawBody).digest("hex");
  }

  /** Prefer passing objects through stableStringify before verify. */
  verifySignature(rawBody: string, signature: string): boolean {
    const expected = this.signPayload(rawBody);
    const a = Buffer.from(expected);
    const b = Buffer.from(signature);
    if (a.length !== b.length) {
      return false;
    }
    return timingSafeEqual(a, b);
  }
}
