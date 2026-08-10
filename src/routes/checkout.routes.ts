import type { FastifyInstance } from "fastify";
import type { AuthPreHandler } from "../platform/http/pre-handlers.js";
import type { CheckoutController } from "../controller/checkout.controller.js";

export function registerCheckoutRoutes(
  app: FastifyInstance,
  deps: {
    checkoutController: CheckoutController;
    requireAuth: AuthPreHandler;
  },
): void {
  const { checkoutController: c, requireAuth } = deps;

  app.post("/api/v1/orders", { preHandler: requireAuth }, c.createOrder);
  app.get("/api/v1/orders", { preHandler: requireAuth }, c.listOrders);
  app.get("/api/v1/orders/:orderId", { preHandler: requireAuth }, c.getOrder);
  app.post(
    "/api/v1/payments/fake/:paymentId/approve",
    { preHandler: requireAuth },
    c.approveFakePayment,
  );
  app.post(
    "/api/v1/payments/fake/:paymentId/fail",
    { preHandler: requireAuth },
    c.failFakePayment,
  );
  app.post("/api/v1/payments/webhooks/fake", c.fakeWebhook);
}
