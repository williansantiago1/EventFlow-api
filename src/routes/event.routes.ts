import type { FastifyInstance } from "fastify";
import type { AuthPreHandler } from "../platform/http/pre-handlers.js";
import type { EventController } from "../controller/event.controller.js";

export function registerEventRoutes(
  app: FastifyInstance,
  deps: {
    eventController: EventController;
    requireAuth: AuthPreHandler;
  },
): void {
  const { eventController: c, requireAuth } = deps;

  app.get("/api/v1/events", c.listPublic);
  app.get("/api/v1/categories", c.listCategories);
  app.get("/api/v1/events/:slug", c.getBySlug);
  app.get(
    "/api/v1/organizers/:organizerId/events",
    { preHandler: requireAuth },
    c.listForOrganizer,
  );
  app.post(
    "/api/v1/organizers/:organizerId/events",
    { preHandler: requireAuth },
    c.create,
  );
  app.get(
    "/api/v1/events/id/:eventId",
    { preHandler: requireAuth },
    c.getManageById,
  );
  app.patch("/api/v1/events/id/:eventId", { preHandler: requireAuth }, c.update);
  app.post(
    "/api/v1/events/id/:eventId/publish",
    { preHandler: requireAuth },
    c.publish,
  );
  app.post(
    "/api/v1/events/id/:eventId/cancel",
    { preHandler: requireAuth },
    c.cancel,
  );
  app.post(
    "/api/v1/events/id/:eventId/finish",
    { preHandler: requireAuth },
    c.finish,
  );
}
