import type { FastifyInstance } from "fastify";
import type { AuthPreHandler } from "../platform/http/pre-handlers.js";
import type { TicketingController } from "../controller/ticketing.controller.js";

export function registerTicketingRoutes(
  app: FastifyInstance,
  deps: {
    ticketingController: TicketingController;
    requireAuth: AuthPreHandler;
  },
): void {
  const { ticketingController: c, requireAuth } = deps;

  app.post(
    "/api/v1/events/id/:eventId/lots",
    { preHandler: requireAuth },
    c.createLot,
  );
  app.post(
    "/api/v1/events/id/:eventId/offers",
    { preHandler: requireAuth },
    c.createOffer,
  );
  app.post("/api/v1/reservations", { preHandler: requireAuth }, c.createReservation);
  app.post(
    "/api/v1/reservations/:reservationId/cancel",
    { preHandler: requireAuth },
    c.cancelReservation,
  );
}
