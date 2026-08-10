import type { FastifyInstance } from "fastify";
import type { AuthPreHandler } from "../platform/http/pre-handlers.js";
import type { OrganizerController } from "../controller/organizer.controller.js";

export function registerOrganizerRoutes(
  app: FastifyInstance,
  deps: {
    organizerController: OrganizerController;
    requireAuth: AuthPreHandler;
  },
): void {
  const { organizerController: c, requireAuth } = deps;

  app.post("/api/v1/organizers", { preHandler: requireAuth }, c.create);
  app.get("/api/v1/organizers", { preHandler: requireAuth }, c.list);
  app.get("/api/v1/organizers/:organizerId", { preHandler: requireAuth }, c.getById);
  app.get(
    "/api/v1/organizers/:organizerId/members",
    { preHandler: requireAuth },
    c.listMembers,
  );
  app.post(
    "/api/v1/organizers/:organizerId/members",
    { preHandler: requireAuth },
    c.addMember,
  );
}
