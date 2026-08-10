import type { FastifyInstance } from "fastify";
import type { AuthPreHandler } from "../platform/http/pre-handlers.js";
import type { AuthController } from "../controller/auth.controller.js";

export function registerAuthRoutes(
  app: FastifyInstance,
  deps: {
    authController: AuthController;
    requireAuth: AuthPreHandler;
  },
): void {
  const { authController: c, requireAuth } = deps;

  app.post(
    "/api/v1/auth/register",
    {
      config: {
        rateLimit: {
          max: 20,
          timeWindow: "1 minute",
        },
      },
    },
    c.register,
  );

  app.post(
    "/api/v1/auth/login",
    {
      config: {
        rateLimit: {
          max: 20,
          timeWindow: "1 minute",
        },
      },
    },
    c.login,
  );

  app.post("/api/v1/auth/refresh", c.refresh);

  app.post("/api/v1/auth/logout", { preHandler: requireAuth }, c.logout);

  app.get("/api/v1/auth/me", { preHandler: requireAuth }, c.me);
}
