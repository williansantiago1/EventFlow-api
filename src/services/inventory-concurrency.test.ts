import { afterAll, describe, expect, it } from "vitest";
import { createPrismaClient } from "../db/client.js";
import { AppError, ErrorCodes, IdPrefixes, createId } from "../lib/index.js";

import { IdempotencyStore } from "../platform/idempotency/idempotency-store.js";
import { OrganizerRepository } from "../repository/organizer.repository.js";
import { OrganizerService } from "./organizer.service.js";
import { TicketingRepository } from "../repository/ticketing.repository.js";
import { TicketingService } from "./ticketing.service.js";

const hasDatabase = Boolean(process.env.DATABASE_URL);

const describeDb = hasDatabase ? describe : describe.skip;

describeDb("TicketingService inventory concurrency", () => {
  const prisma = createPrismaClient(process.env.DATABASE_URL);
  const created = {
    userIds: [] as string[],
    organizerId: "",
    eventId: "",
    offerId: "",
  };

  afterAll(async () => {
    if (created.eventId) {
      await prisma.reservationItem.deleteMany({
        where: { reservation: { eventId: created.eventId } },
      });
      await prisma.reservation.deleteMany({ where: { eventId: created.eventId } });
      await prisma.inventory.deleteMany({ where: { offerId: created.offerId } });
      await prisma.ticketOffer.deleteMany({ where: { eventId: created.eventId } });
      await prisma.ticketLot.deleteMany({ where: { eventId: created.eventId } });
      await prisma.eventLocation.deleteMany({ where: { eventId: created.eventId } });
      await prisma.event.deleteMany({ where: { id: created.eventId } });
    }
    if (created.organizerId) {
      await prisma.organizerMember.deleteMany({ where: { organizerId: created.organizerId } });
      await prisma.organizer.deleteMany({ where: { id: created.organizerId } });
    }
    if (created.userIds.length) {
      await prisma.user.deleteMany({ where: { id: { in: created.userIds } } });
    }
    await prisma.$disconnect();
  });

  it("does not oversell when capacity is 1 under parallel reserves", async () => {
    const ownerId = createId(IdPrefixes.user);
    created.userIds.push(ownerId);
    await prisma.user.create({
      data: {
        id: ownerId,
        email: `concurrency-owner-${ownerId}@eventflow.test`,
        name: "Concurrency Owner",
      },
    });

    const buyerIds = Array.from({ length: 5 }, () => createId(IdPrefixes.user));
    created.userIds.push(...buyerIds);
    await prisma.user.createMany({
      data: buyerIds.map((id, index) => ({
        id,
        email: `concurrency-buyer-${index}-${id}@eventflow.test`,
        name: `Buyer ${index}`,
      })),
    });

    const organizerId = createId(IdPrefixes.organizer);
    created.organizerId = organizerId;
    await prisma.organizer.create({
      data: {
        id: organizerId,
        ownerUserId: ownerId,
        name: "Concurrency Org",
        slug: `concurrency-${organizerId.slice(-8)}`,
      },
    });

    const eventId = createId(IdPrefixes.event);
    created.eventId = eventId;
    await prisma.event.create({
      data: {
        id: eventId,
        organizerId,
        title: "Concurrency Event",
        slug: `concurrency-${eventId.slice(-8)}`,
        status: "PUBLISHED",
        publishedAt: new Date(),
        startsAt: new Date(Date.now() + 86_400_000),
      },
    });

    const lotId = createId(IdPrefixes.lot);
    await prisma.ticketLot.create({
      data: {
        id: lotId,
        eventId,
        name: "Lote",
        status: "ACTIVE",
      },
    });

    const offerId = createId(IdPrefixes.offer);
    created.offerId = offerId;
    await prisma.ticketOffer.create({
      data: {
        id: offerId,
        eventId,
        lotId,
        name: "Pista",
        priceCents: 1000,
        status: "ACTIVE",
        maxPerOrder: 1,
      },
    });
    await prisma.inventory.create({
      data: {
        id: createId(IdPrefixes.inventory),
        offerId,
        capacity: 1,
        reserved: 0,
        sold: 0,
      },
    });

    const queues = {
      reservationExpiration: {
        add: async () => undefined,
      },
    } as unknown as ConstructorParameters<typeof TicketingService>[2];

    const service = new TicketingService(
      new TicketingRepository(prisma),
      new OrganizerService(new OrganizerRepository(prisma)),
      queues,
      new IdempotencyStore(prisma),
      600,
    );

    const results = await Promise.allSettled(
      buyerIds.map((userId, index) =>
        service.createReservation({
          userId,
          eventId,
          items: [{ offerId, quantity: 1 }],
          idempotencyKey: `concurrency-${eventId}-${index}`,
        }),
      ),
    );

    const successes = results.filter((result) => result.status === "fulfilled");
    const soldOut = results.filter(
      (result) =>
        result.status === "rejected" &&
        result.reason instanceof AppError &&
        result.reason.code === ErrorCodes.RESERVATION_SOLD_OUT,
    );

    expect(successes).toHaveLength(1);
    expect(soldOut).toHaveLength(4);

    const inventory = await prisma.inventory.findUniqueOrThrow({ where: { offerId } });
    expect(inventory.reserved).toBe(1);
    expect(inventory.sold).toBe(0);
  });
});
