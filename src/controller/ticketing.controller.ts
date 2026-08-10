import type { FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import { AppError, ErrorCodes } from "../lib/index.js";
import { getAuthUser } from "../platform/http/auth-guard.js";
import {
  getRequestId,
  sendAppError,
  toAppError,
} from "../platform/http/error-handler.js";
import type { TicketingService } from "../services/ticketing.service.js";

function requireIdempotencyKey(request: { headers: Record<string, unknown> }): string {
  const key = request.headers["idempotency-key"];
  if (typeof key !== "string" || key.trim().length === 0) {
    throw new AppError({
      code: ErrorCodes.IDEMPOTENCY_KEY_REQUIRED,
      message: "Header Idempotency-Key é obrigatório.",
      statusCode: 400,
    });
  }
  return key.trim();
}

export class TicketingController {
  constructor(private readonly ticketingService: TicketingService) {}

  createLot = async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const user = getAuthUser(request);
      const { eventId } = request.params as { eventId: string };
      const body = z
        .object({
          name: z.string().trim().min(1).max(120),
          startsAt: z.string().datetime().optional(),
          endsAt: z.string().datetime().optional(),
        })
        .parse(request.body);
      const lot = await this.ticketingService.createLot({
        userId: user.sub,
        eventId,
        ...body,
      });
      return reply.status(201).send({ lot });
    } catch (error) {
      return sendAppError(reply, toAppError(error), getRequestId(request));
    }
  };

  createOffer = async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const user = getAuthUser(request);
      const { eventId } = request.params as { eventId: string };
      const body = z
        .object({
          lotId: z.string().min(1),
          name: z.string().trim().min(1).max(120),
          description: z.string().trim().max(1000).optional(),
          priceCents: z.number().int().min(0),
          capacity: z.number().int().min(1),
          maxPerOrder: z.number().int().min(1).max(50).optional(),
        })
        .parse(request.body);
      const offer = await this.ticketingService.createOffer({
        userId: user.sub,
        eventId,
        ...body,
      });
      return reply.status(201).send({ offer });
    } catch (error) {
      return sendAppError(reply, toAppError(error), getRequestId(request));
    }
  };

  createReservation = async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const user = getAuthUser(request);
      const idempotencyKey = requireIdempotencyKey(request);
      const body = z
        .object({
          eventId: z.string().min(1),
          items: z
            .array(
              z.object({
                offerId: z.string().min(1),
                quantity: z.number().int().min(1).max(50),
              }),
            )
            .min(1),
        })
        .parse(request.body);

      const result = await this.ticketingService.createReservation({
        userId: user.sub,
        eventId: body.eventId,
        items: body.items,
        idempotencyKey,
      });
      return reply.status(result.statusCode).send(result.body);
    } catch (error) {
      return sendAppError(reply, toAppError(error), getRequestId(request));
    }
  };

  cancelReservation = async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const user = getAuthUser(request);
      const { reservationId } = request.params as { reservationId: string };
      await this.ticketingService.cancelReservation(reservationId, user.sub);
      return reply.status(204).send();
    } catch (error) {
      return sendAppError(reply, toAppError(error), getRequestId(request));
    }
  };
}
