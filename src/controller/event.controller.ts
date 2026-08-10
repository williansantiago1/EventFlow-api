import type { FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import { AppError } from "../lib/index.js";
import { getAuthUser } from "../platform/http/auth-guard.js";
import {
  getRequestId,
  sendAppError,
  toAppError,
} from "../platform/http/error-handler.js";
import type { EventService } from "../services/event.service.js";

export class EventController {
  constructor(private readonly eventService: EventService) {}

  listPublic = async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const query = z
        .object({
          cursor: z.string().optional(),
          limit: z.coerce.number().int().positive().max(100).optional(),
          q: z.string().optional(),
          city: z.string().optional(),
          categorySlug: z.string().optional(),
        })
        .parse(request.query);
      const result = await this.eventService.listPublic(query);
      return reply.send(result);
    } catch (error) {
      return sendAppError(reply, toAppError(error), getRequestId(request));
    }
  };

  listCategories = async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const items = await this.eventService.listCategories();
      return reply.send({ items });
    } catch (error) {
      return sendAppError(reply, toAppError(error), getRequestId(request));
    }
  };

  getBySlug = async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const { slug } = request.params as { slug: string };
      const event = await this.eventService.getBySlug(slug);
      return reply.send({ event });
    } catch (error) {
      return sendAppError(reply, toAppError(error), getRequestId(request));
    }
  };

  getManageById = async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const user = getAuthUser(request);
      const { eventId } = request.params as { eventId: string };
      const event = await this.eventService.getManageById(eventId, user.sub);
      return reply.send({ event });
    } catch (error) {
      return sendAppError(reply, toAppError(error), getRequestId(request));
    }
  };

  listForOrganizer = async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const user = getAuthUser(request);
      const { organizerId } = request.params as { organizerId: string };
      const result = await this.eventService.listForOrganizer(organizerId, user.sub);
      return reply.send(result);
    } catch (error) {
      return sendAppError(reply, toAppError(error), getRequestId(request));
    }
  };

  create = async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const user = getAuthUser(request);
      const { organizerId } = request.params as { organizerId: string };
      const body = z
        .object({
          title: z.string().trim().min(3).max(160),
          summary: z.string().trim().max(280).optional(),
          description: z.string().trim().max(10_000).optional(),
          coverImageUrl: z.string().url().optional(),
          timezone: z.string().optional(),
          startsAt: z.string().datetime().optional(),
          endsAt: z.string().datetime().optional(),
          categoryId: z.string().optional(),
          location: z
            .object({
              venueName: z.string().min(1),
              addressLine1: z.string().min(1),
              addressLine2: z.string().optional(),
              city: z.string().min(1),
              state: z.string().min(1),
              country: z.string().optional(),
              postalCode: z.string().optional(),
            })
            .optional(),
        })
        .parse(request.body);

      const event = await this.eventService.create({
        userId: user.sub,
        organizerId,
        ...body,
      });
      return reply.status(201).send({ event });
    } catch (error) {
      if (error instanceof z.ZodError) {
        return sendAppError(
          reply,
          AppError.validation("Payload inválido."),
          getRequestId(request),
        );
      }
      return sendAppError(reply, toAppError(error), getRequestId(request));
    }
  };

  update = async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const user = getAuthUser(request);
      const { eventId } = request.params as { eventId: string };
      const body = z
        .object({
          title: z.string().trim().min(3).max(160).optional(),
          summary: z.string().trim().max(280).optional(),
          description: z.string().trim().max(10_000).optional(),
          coverImageUrl: z.string().url().optional(),
          startsAt: z.string().datetime().nullable().optional(),
          endsAt: z.string().datetime().nullable().optional(),
        })
        .parse(request.body);
      const event = await this.eventService.update(eventId, user.sub, body);
      return reply.send({ event });
    } catch (error) {
      return sendAppError(reply, toAppError(error), getRequestId(request));
    }
  };

  publish = async (request: FastifyRequest, reply: FastifyReply) => {
    return this.transition(request, reply, "PUBLISHED");
  };

  cancel = async (request: FastifyRequest, reply: FastifyReply) => {
    return this.transition(request, reply, "CANCELLED");
  };

  finish = async (request: FastifyRequest, reply: FastifyReply) => {
    return this.transition(request, reply, "FINISHED");
  };

  private async transition(
    request: FastifyRequest,
    reply: FastifyReply,
    status: "PUBLISHED" | "CANCELLED" | "FINISHED",
  ) {
    try {
      const user = getAuthUser(request);
      const { eventId } = request.params as { eventId: string };
      const event = await this.eventService.transition(eventId, user.sub, status);
      return reply.send({ event });
    } catch (error) {
      return sendAppError(reply, toAppError(error), getRequestId(request));
    }
  }
}
