import type { FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import { AppError, ErrorCodes, stableStringify } from "../lib/index.js";
import { getAuthUser } from "../platform/http/auth-guard.js";
import {
  getRequestId,
  sendAppError,
  toAppError,
} from "../platform/http/error-handler.js";
import type { CheckoutService } from "../services/checkout.service.js";

export class CheckoutController {
  constructor(private readonly checkoutService: CheckoutService) {}

  createOrder = async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const user = getAuthUser(request);
      const key = request.headers["idempotency-key"];
      if (typeof key !== "string" || !key.trim()) {
        throw new AppError({
          code: ErrorCodes.IDEMPOTENCY_KEY_REQUIRED,
          message: "Header Idempotency-Key é obrigatório.",
          statusCode: 400,
        });
      }
      const body = z
        .object({
          reservationId: z.string().min(1),
        })
        .parse(request.body);
      const result = await this.checkoutService.createOrder({
        userId: user.sub,
        reservationId: body.reservationId,
        idempotencyKey: key.trim(),
      });
      return reply.status(result.statusCode).send(result.body);
    } catch (error) {
      return sendAppError(reply, toAppError(error), getRequestId(request));
    }
  };

  listOrders = async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const user = getAuthUser(request);
      const orders = await this.checkoutService.listOrders(user.sub);
      return reply.send({ items: orders });
    } catch (error) {
      return sendAppError(reply, toAppError(error), getRequestId(request));
    }
  };

  getOrder = async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const user = getAuthUser(request);
      const { orderId } = request.params as { orderId: string };
      const order = await this.checkoutService.getOrder(orderId, user.sub);
      return reply.send({ order });
    } catch (error) {
      return sendAppError(reply, toAppError(error), getRequestId(request));
    }
  };

  approveFakePayment = async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const { paymentId } = request.params as { paymentId: string };
      const result = await this.checkoutService.simulateFakePayment(
        paymentId,
        "APPROVED",
      );
      return reply.status(202).send(result);
    } catch (error) {
      return sendAppError(reply, toAppError(error), getRequestId(request));
    }
  };

  failFakePayment = async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const { paymentId } = request.params as { paymentId: string };
      const result = await this.checkoutService.simulateFakePayment(
        paymentId,
        "FAILED",
      );
      return reply.status(202).send(result);
    } catch (error) {
      return sendAppError(reply, toAppError(error), getRequestId(request));
    }
  };

  fakeWebhook = async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const signatureHeader = request.headers["x-eventflow-signature"];
      if (typeof signatureHeader !== "string") {
        throw new AppError({
          code: ErrorCodes.PAYMENT_SIGNATURE_INVALID,
          message: "Assinatura ausente.",
          statusCode: 400,
        });
      }
      const raw = stableStringify(request.body ?? {});
      if (!this.checkoutService.verifySignature(raw, signatureHeader)) {
        throw new AppError({
          code: ErrorCodes.PAYMENT_SIGNATURE_INVALID,
          message: "Assinatura inválida.",
          statusCode: 400,
        });
      }
      return reply.status(202).send({ accepted: true });
    } catch (error) {
      return sendAppError(reply, toAppError(error), getRequestId(request));
    }
  };
}
