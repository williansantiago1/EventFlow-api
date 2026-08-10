import Fastify from "fastify";
import cors from "@fastify/cors";
import cookie from "@fastify/cookie";
import helmet from "@fastify/helmet";
import rateLimit from "@fastify/rate-limit";
import type { AppContainer } from "./composition-root.js";
import { createAuthGuard } from "./platform/http/auth-guard.js";
import { errorHandler, getRequestId } from "./platform/http/error-handler.js";
import { registerAuthRoutes } from "./routes/auth.routes.js";
import { registerOrganizerRoutes } from "./routes/organizer.routes.js";
import { registerEventRoutes } from "./routes/event.routes.js";
import { registerTicketingRoutes } from "./routes/ticketing.routes.js";
import { registerCheckoutRoutes } from "./routes/checkout.routes.js";
import { registerTicketRoutes } from "./routes/ticket.routes.js";
import { registerDashboardRoutes } from "./routes/dashboard.routes.js";
import { registerJobsRoutes } from "./routes/jobs.routes.js";
import { registerWsRoutes } from "./routes/ws.routes.js";

export async function createApp(container: AppContainer) {
  const app = Fastify({
    logger: {
      level: container.env.LOG_MIN_LEVEL.toLowerCase(),
    },
    requestIdHeader: "x-request-id",
    genReqId: (req) => getRequestId(req as never),
  });

  await app.register(helmet, { global: true });
  await app.register(cors, {
    origin: container.env.WEB_ORIGINS,
    credentials: true,
  });
  await app.register(cookie);
  await app.register(rateLimit, {
    global: true,
    max: 300,
    timeWindow: "1 minute",
  });

  app.removeContentTypeParser("application/json");
  app.addContentTypeParser(
    ["application/json", "application/x-www-form-urlencoded"],
    { parseAs: "string" },
    (request, body, done) => {
      const raw = typeof body === "string" ? body : "";
      if (!raw.trim()) {
        done(null, {});
        return;
      }
      if (
        request.headers["content-type"]?.includes(
          "application/x-www-form-urlencoded",
        )
      ) {
        done(null, Object.fromEntries(new URLSearchParams(raw)));
        return;
      }
      try {
        done(null, JSON.parse(raw) as unknown);
      } catch (error) {
        done(error as Error, undefined);
      }
    },
  );

  app.setErrorHandler(errorHandler);

  const requireAuth = createAuthGuard({
    tokenConfig: container.tokenConfig,
    accessCookieName: container.env.ACCESS_COOKIE_NAME,
  });

  app.get("/api/v1/health", async () => ({
    status: "ok",
    service: "eventflow-api",
    timestamp: new Date().toISOString(),
  }));

  app.post("/api/v1/platform/outbox/publish", async (_request, reply) => {
    const published = await container.outboxPublisher.publishBatch();
    return reply.send({ published });
  });

  await registerWsRoutes(app, { redisUrl: container.env.REDIS_URL });

  registerAuthRoutes(app, {
    authController: container.authController,
    requireAuth,
  });
  registerOrganizerRoutes(app, {
    organizerController: container.organizerController,
    requireAuth,
  });
  registerEventRoutes(app, {
    eventController: container.eventController,
    requireAuth,
  });
  registerTicketingRoutes(app, {
    ticketingController: container.ticketingController,
    requireAuth,
  });
  registerCheckoutRoutes(app, {
    checkoutController: container.checkoutController,
    requireAuth,
  });
  registerTicketRoutes(app, {
    ticketController: container.ticketController,
    requireAuth,
  });
  registerDashboardRoutes(app, {
    dashboardController: container.dashboardController,
    requireAuth,
  });
  registerJobsRoutes(app, {
    jobsController: container.jobsController,
    requireAuth,
  });

  return app;
}
