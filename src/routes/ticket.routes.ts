import type { FastifyInstance } from "fastify";
import type { AuthPreHandler } from "../platform/http/pre-handlers.js";
import type { TicketController } from "../controller/ticket.controller.js";

export function registerTicketRoutes(
  app: FastifyInstance,
  deps: {
    ticketController: TicketController;
    requireAuth: AuthPreHandler;
  },
): void {
  const { ticketController: c, requireAuth } = deps;

  app.get("/api/v1/tickets/mine", { preHandler: requireAuth }, c.listMine);

  app.post(
    "/api/v1/events/id/:eventId/checkins",
    {
      preHandler: requireAuth,
      config: {
        rateLimit: {
          max: 60,
          timeWindow: "1 minute",
        },
      },
    },
    c.checkIn,
  );
}
