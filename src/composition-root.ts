import type { ApiEnvironment } from "./config/index.js";
import { getPrismaClient } from "./db/client.js";
import { createEventFlowQueues, createRedisConnection } from "./queue/index.js";

import { AuthRepository } from "./repository/auth.repository.js";
import { UserRepository } from "./repository/user.repository.js";
import { OrganizerRepository } from "./repository/organizer.repository.js";
import { EventRepository } from "./repository/event.repository.js";
import { TicketingRepository } from "./repository/ticketing.repository.js";
import { CheckoutRepository } from "./repository/checkout.repository.js";
import { TicketRepository } from "./repository/ticket.repository.js";
import { DashboardRepository } from "./repository/dashboard.repository.js";
import { FailedJobRepository } from "./repository/failed-job.repository.js";

import { AuthService } from "./services/auth.service.js";
import { OrganizerService } from "./services/organizer.service.js";
import { EventService } from "./services/event.service.js";
import { TicketingService } from "./services/ticketing.service.js";
import { CheckoutService } from "./services/checkout.service.js";
import { TicketService } from "./services/ticket.service.js";
import { DashboardService } from "./services/dashboard.service.js";
import { JobsService } from "./services/jobs.service.js";
import { OutboxPublisher } from "./services/outbox-publisher.js";

import { AuthController } from "./controller/auth.controller.js";
import { OrganizerController } from "./controller/organizer.controller.js";
import { EventController } from "./controller/event.controller.js";
import { TicketingController } from "./controller/ticketing.controller.js";
import { CheckoutController } from "./controller/checkout.controller.js";
import { TicketController } from "./controller/ticket.controller.js";
import { DashboardController } from "./controller/dashboard.controller.js";
import { JobsController } from "./controller/jobs.controller.js";

import { IdempotencyStore } from "./platform/idempotency/idempotency-store.js";
import type { TokenConfig } from "./platform/auth/jwt.js";

export type AppContainer = {
  env: ApiEnvironment;
  prisma: ReturnType<typeof getPrismaClient>;
  redis: ReturnType<typeof createRedisConnection>;
  queues: ReturnType<typeof createEventFlowQueues>;
  tokenConfig: TokenConfig;
  authService: AuthService;
  authController: AuthController;
  organizerService: OrganizerService;
  organizerController: OrganizerController;
  eventService: EventService;
  eventController: EventController;
  ticketingService: TicketingService;
  ticketingController: TicketingController;
  checkoutService: CheckoutService;
  checkoutController: CheckoutController;
  ticketService: TicketService;
  ticketController: TicketController;
  dashboardService: DashboardService;
  dashboardController: DashboardController;
  jobsController: JobsController;
  outboxPublisher: OutboxPublisher;
  idempotencyStore: IdempotencyStore;
  dispose: () => Promise<void>;
};

export function createContainer(env: ApiEnvironment): AppContainer {
  const prisma = getPrismaClient(env.DATABASE_URL);
  const redis = createRedisConnection(env.REDIS_URL);
  const queues = createEventFlowQueues(redis, env.BULLMQ_PREFIX);
  const tokenConfig: TokenConfig = {
    secret: env.JWT_SECRET,
    issuer: env.JWT_ISSUER,
    audience: env.JWT_AUDIENCE,
    accessTtlSeconds: env.ACCESS_TOKEN_TTL_SECONDS,
  };

  const idempotencyStore = new IdempotencyStore(prisma);

  const userRepository = new UserRepository(prisma);
  const authRepository = new AuthRepository(prisma);
  const authService = new AuthService(
    userRepository,
    authRepository,
    tokenConfig,
    env.REFRESH_TOKEN_TTL_SECONDS,
  );
  const authController = new AuthController(authService, {
    cookieNames: {
      access: env.ACCESS_COOKIE_NAME,
      refresh: env.REFRESH_COOKIE_NAME,
      csrf: env.CSRF_COOKIE_NAME,
    },
    cookieSecure: env.COOKIE_SECURE,
    accessTtlSeconds: env.ACCESS_TOKEN_TTL_SECONDS,
    refreshTtlSeconds: env.REFRESH_TOKEN_TTL_SECONDS,
  });

  const organizerRepository = new OrganizerRepository(prisma);
  const organizerService = new OrganizerService(organizerRepository);
  const organizerController = new OrganizerController(organizerService);

  const eventRepository = new EventRepository(prisma);
  const eventService = new EventService(eventRepository, organizerService);
  const eventController = new EventController(eventService);

  const ticketingRepository = new TicketingRepository(prisma);
  const ticketingService = new TicketingService(
    ticketingRepository,
    organizerService,
    queues,
    idempotencyStore,
    env.RESERVATION_TTL_SECONDS,
  );
  const ticketingController = new TicketingController(ticketingService);

  const checkoutRepository = new CheckoutRepository(prisma);
  const checkoutService = new CheckoutService(
    checkoutRepository,
    queues,
    idempotencyStore,
    env.PAYMENT_WEBHOOK_SECRET,
  );
  const checkoutController = new CheckoutController(checkoutService);

  const ticketRepository = new TicketRepository(prisma);
  const ticketService = new TicketService(ticketRepository, organizerService);
  const ticketController = new TicketController(ticketService);

  const dashboardRepository = new DashboardRepository(prisma);
  const dashboardService = new DashboardService(
    dashboardRepository,
    organizerService,
  );
  const dashboardController = new DashboardController(dashboardService);

  const failedJobRepository = new FailedJobRepository(prisma);
  const jobsService = new JobsService(failedJobRepository);
  const jobsController = new JobsController(jobsService);
  const outboxPublisher = new OutboxPublisher(prisma, redis);

  return {
    env,
    prisma,
    redis,
    queues,
    tokenConfig,
    authService,
    authController,
    organizerService,
    organizerController,
    eventService,
    eventController,
    ticketingService,
    ticketingController,
    checkoutService,
    checkoutController,
    ticketService,
    ticketController,
    dashboardService,
    dashboardController,
    jobsController,
    outboxPublisher,
    idempotencyStore,
    dispose: async () => {
      await Promise.all([
        queues.reservationExpiration.close(),
        queues.paymentWebhook.close(),
        queues.ticketIssuance.close(),
        queues.outboxPublisher.close(),
      ]);
      redis.disconnect();
      await prisma.$disconnect();
    },
  };
}
