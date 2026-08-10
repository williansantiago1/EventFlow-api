import type { FastifyInstance } from "fastify";
import type { AuthPreHandler } from "../platform/http/pre-handlers.js";
import type { JobsController } from "../controller/jobs.controller.js";

export function registerJobsRoutes(
  app: FastifyInstance,
  deps: {
    jobsController: JobsController;
    requireAuth: AuthPreHandler;
  },
): void {
  const { jobsController: c, requireAuth } = deps;

  app.get(
    "/api/v1/platform/failed-jobs",
    { preHandler: requireAuth },
    c.listFailedJobs,
  );
  app.post(
    "/api/v1/platform/failed-jobs/:id/resolve",
    { preHandler: requireAuth },
    c.resolveFailedJob,
  );
}
