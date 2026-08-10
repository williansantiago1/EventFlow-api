import type { Prisma, PrismaClient } from "../db/client.js";
import { AppError, ErrorCodes, createId, IdPrefixes, multiplyMoney, money, addMoney } from "../lib/index.js";
import type {
  EventRef,
  OfferWithInventoryAndLot,
  ReservationWithItems,
  TicketLotEntity,
} from "../entities/ticket-lot.entity.js";

type Tx = Prisma.TransactionClient;

export class TicketingRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async findEventById(eventId: string): Promise<EventRef | null> {
    return this.prisma.event.findUnique({
      where: { id: eventId },
      select: { id: true, organizerId: true, status: true },
    });
  }

  async createLot(input: {
    id: string;
    eventId: string;
    name: string;
    startsAt?: Date;
    endsAt?: Date;
  }): Promise<TicketLotEntity> {
    return this.prisma.ticketLot.create({
      data: {
        id: input.id,
        eventId: input.eventId,
        name: input.name,
        status: "ACTIVE",
        startsAt: input.startsAt,
        endsAt: input.endsAt,
      },
    });
  }

  async findLotByIdAndEvent(
    lotId: string,
    eventId: string,
  ): Promise<TicketLotEntity | null> {
    return this.prisma.ticketLot.findFirst({
      where: { id: lotId, eventId },
    });
  }

  async createOfferWithInventory(input: {
    offerId: string;
    eventId: string;
    lotId: string;
    name: string;
    description?: string;
    priceCents: number;
    capacity: number;
    maxPerOrder: number;
  }): Promise<OfferWithInventoryAndLot> {
    await this.prisma.$transaction(async (tx: Tx) => {
      await tx.ticketOffer.create({
        data: {
          id: input.offerId,
          eventId: input.eventId,
          lotId: input.lotId,
          name: input.name,
          description: input.description,
          priceCents: input.priceCents,
          status: "ACTIVE",
          maxPerOrder: input.maxPerOrder,
        },
      });
      await tx.inventory.create({
        data: {
          id: createId(IdPrefixes.inventory),
          offerId: input.offerId,
          capacity: input.capacity,
        },
      });
    });

    return this.prisma.ticketOffer.findUniqueOrThrow({
      where: { id: input.offerId },
      include: { inventory: true, lot: true },
    });
  }

  async createReservationWithInventory(input: {
    reservationId: string;
    eventId: string;
    userId: string;
    idempotencyKey: string;
    expiresAt: Date;
    items: Array<{ offerId: string; quantity: number }>;
  }): Promise<ReservationWithItems> {
    return this.prisma.$transaction(async (tx: Tx) => {
      let total = money(0);
      const lineItems: Array<{
        offerId: string;
        quantity: number;
        unitPriceCents: number;
      }> = [];

      for (const item of input.items) {
        if (!Number.isInteger(item.quantity) || item.quantity < 1) {
          throw AppError.validation("Quantidade inválida.");
        }

        const offer = await tx.ticketOffer.findFirst({
          where: {
            id: item.offerId,
            eventId: input.eventId,
            status: "ACTIVE",
          },
          include: { inventory: true },
        });
        if (!offer?.inventory) {
          throw AppError.notFound(ErrorCodes.OFFER_NOT_FOUND, "Oferta não encontrada.");
        }
        if (item.quantity > offer.maxPerOrder) {
          throw AppError.validation(
            `Quantidade máxima por pedido para ${offer.name} é ${offer.maxPerOrder}.`,
          );
        }

        const updated = await tx.$executeRaw`
          UPDATE inventory
          SET reserved = reserved + ${item.quantity},
              version = version + 1,
              "updatedAt" = NOW()
          WHERE id = ${offer.inventory.id}
            AND capacity - reserved - sold >= ${item.quantity}
        `;

        if (updated !== 1) {
          throw AppError.unprocessable(
            ErrorCodes.RESERVATION_SOLD_OUT,
            "Não há quantidade disponível.",
          );
        }

        lineItems.push({
          offerId: offer.id,
          quantity: item.quantity,
          unitPriceCents: offer.priceCents,
        });
        total = addMoney(total, multiplyMoney(money(offer.priceCents), item.quantity));
      }

      await tx.reservation.create({
        data: {
          id: input.reservationId,
          eventId: input.eventId,
          userId: input.userId,
          status: "ACTIVE",
          expiresAt: input.expiresAt,
          idempotencyKey: input.idempotencyKey,
          totalCents: total.amountCents,
          items: {
            create: lineItems.map((line) => ({
              id: createId(IdPrefixes.reservationItem),
              offerId: line.offerId,
              quantity: line.quantity,
              unitPriceCents: line.unitPriceCents,
            })),
          },
        },
      });

      await tx.outboxEvent.create({
        data: {
          id: createId(IdPrefixes.outbox),
          aggregateType: "reservation",
          aggregateId: input.reservationId,
          eventType: "reservation.created",
          payloadJson: {
            reservationId: input.reservationId,
            expiresAt: input.expiresAt.toISOString(),
          },
        },
      });

      return tx.reservation.findUniqueOrThrow({
        where: { id: input.reservationId },
        include: { items: true },
      });
    });
  }

  async releaseReservation(
    reservationId: string,
    userId: string | undefined,
    to: "CANCELLED" | "EXPIRED",
  ): Promise<void> {
    await this.prisma.$transaction(async (tx: Tx) => {
      const reservation = await tx.reservation.findUnique({
        where: { id: reservationId },
        include: { items: true },
      });
      if (!reservation) {
        return;
      }
      if (userId && reservation.userId !== userId) {
        throw AppError.forbidden();
      }
      if (reservation.status !== "ACTIVE") {
        return;
      }

      for (const item of reservation.items) {
        await tx.$executeRaw`
          UPDATE inventory
          SET reserved = reserved - ${item.quantity},
              version = version + 1,
              "updatedAt" = NOW()
          WHERE "offerId" = ${item.offerId}
            AND reserved >= ${item.quantity}
        `;
      }

      await tx.reservation.update({
        where: { id: reservationId },
        data: {
          status: to,
          cancelledAt: to === "CANCELLED" ? new Date() : undefined,
          expiredAt: to === "EXPIRED" ? new Date() : undefined,
        },
      });
    });
  }
}
