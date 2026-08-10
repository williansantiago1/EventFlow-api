import type { FastifyReply, FastifyRequest } from "fastify";
import {
  getRequestId,
  sendAppError,
  toAppError,
} from "../platform/http/error-handler.js";
import type { JobsService } from "../services/jobs.service.js";

export class JobsController {
  constructor(private readonly jobsService: JobsService) {}

  listFailedJobs = async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const failedJobs = await this.jobsService.listFailedJobs();
      return reply.send({ failedJobs });
    } catch (error) {
      return sendAppError(reply, toAppError(error), getRequestId(request));
    }
  };

  resolveFailedJob = async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const { id } = request.params as { id: string };
      const failedJob = await this.jobsService.resolveFailedJob(id);
      return reply.send({ failedJob });
    } catch (error) {
      return sendAppError(reply, toAppError(error), getRequestId(request));
    }
  };
}
