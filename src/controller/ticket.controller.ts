import type { FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import { getAuthUser } from "../platform/http/auth-guard.js";
import {
  getRequestId,
  sendAppError,
  toAppError,
} from "../platform/http/error-handler.js";
import type { TicketService } from "../services/ticket.service.js";

export class TicketController {
  constructor(private readonly ticketService: TicketService) {}

  listMine = async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const user = getAuthUser(request);
      const items = await this.ticketService.listMine(user.sub);
      return reply.send({ items });
    } catch (error) {
      return sendAppError(reply, toAppError(error), getRequestId(request));
    }
  };

  checkIn = async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const user = getAuthUser(request);
      const { eventId } = request.params as { eventId: string };
      const body = z.object({ qrToken: z.string().min(1) }).parse(request.body);
      const result = await this.ticketService.checkIn({
        operatorUserId: user.sub,
        eventId,
        qrToken: body.qrToken,
      });
      return reply.status(result.replayed ? 200 : 201).send(result);
    } catch (error) {
      return sendAppError(reply, toAppError(error), getRequestId(request));
    }
  };
}
