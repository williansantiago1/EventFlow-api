import type { FastifyInstance } from "fastify";
import type { AuthPreHandler } from "../platform/http/pre-handlers.js";
import type { DashboardController } from "../controller/dashboard.controller.js";

export function registerDashboardRoutes(
  app: FastifyInstance,
  deps: {
    dashboardController: DashboardController;
    requireAuth: AuthPreHandler;
  },
): void {
  const { dashboardController: c, requireAuth } = deps;

  app.get(
    "/api/v1/organizers/:organizerId/dashboard",
    { preHandler: requireAuth },
    c.getDashboard,
  );
  app.get(
    "/api/v1/organizers/:organizerId/dashboard.csv",
    { preHandler: requireAuth },
    c.getDashboardCsv,
  );
}
