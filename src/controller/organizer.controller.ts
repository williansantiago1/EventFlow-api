import type { FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import { AppError } from "../lib/index.js";
import { getAuthUser } from "../platform/http/auth-guard.js";
import {
  getRequestId,
  sendAppError,
  toAppError,
} from "../platform/http/error-handler.js";
import type { OrganizerService } from "../services/organizer.service.js";

export class OrganizerController {
  constructor(private readonly organizerService: OrganizerService) {}

  create = async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const user = getAuthUser(request);
      const body = z
        .object({
          name: z.string().trim().min(2).max(120),
          description: z.string().trim().max(2000).optional(),
          slug: z.string().trim().min(2).max(80).optional(),
        })
        .parse(request.body);
      const organizer = await this.organizerService.create({
        userId: user.sub,
        ...body,
      });
      return reply.status(201).send({ organizer });
    } catch (error) {
      return sendAppError(reply, toAppError(error), getRequestId(request));
    }
  };

  list = async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const user = getAuthUser(request);
      const result = await this.organizerService.listForUser(user.sub);
      return reply.send(result);
    } catch (error) {
      return sendAppError(reply, toAppError(error), getRequestId(request));
    }
  };

  getById = async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const user = getAuthUser(request);
      const { organizerId } = request.params as { organizerId: string };
      const organizer = await this.organizerService.getByIdForUser(
        organizerId,
        user.sub,
      );
      return reply.send({ organizer });
    } catch (error) {
      return sendAppError(reply, toAppError(error), getRequestId(request));
    }
  };

  listMembers = async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const user = getAuthUser(request);
      const { organizerId } = request.params as { organizerId: string };
      const members = await this.organizerService.listMembers(
        organizerId,
        user.sub,
      );
      return reply.send({ items: members });
    } catch (error) {
      return sendAppError(reply, toAppError(error), getRequestId(request));
    }
  };

  addMember = async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const user = getAuthUser(request);
      const { organizerId } = request.params as { organizerId: string };
      const body = z
        .object({
          email: z.string().email(),
          role: z.enum(["MANAGER", "CHECKIN"]),
        })
        .parse(request.body);
      const member = await this.organizerService.addMember({
        organizerId,
        actorUserId: user.sub,
        email: body.email,
        role: body.role,
      });
      return reply.status(201).send({ member });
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
}
