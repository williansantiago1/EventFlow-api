import {
  AppError,
  ErrorCodes,
  createId,
  IdPrefixes,
} from "../lib/index.js";
import type { OrganizerService } from "./organizer.service.js";
import type { EventFlowQueues } from "../queue/index.js";
import type { IdempotencyStore } from "../platform/idempotency/idempotency-store.js";
import type { TicketingRepository } from "../repository/ticketing.repository.js";

export class TicketingService {
  constructor(
    private readonly ticketing: TicketingRepository,
    private readonly organizers: OrganizerService,
    private readonly queues: EventFlowQueues,
    private readonly idempotency: IdempotencyStore,
    private readonly reservationTtlSeconds: number,
  ) {}

  async createLot(input: {
    userId: string;
    eventId: string;
    name: string;
    startsAt?: string;
    endsAt?: string;
  }) {
    const event = await this.requireEventManage(input.eventId, input.userId);
    return this.ticketing.createLot({
      id: createId(IdPrefixes.lot),
      eventId: event.id,
      name: input.name.trim(),
      startsAt: input.startsAt ? new Date(input.startsAt) : undefined,
      endsAt: input.endsAt ? new Date(input.endsAt) : undefined,
    });
  }

  async createOffer(input: {
    userId: string;
    eventId: string;
    lotId: string;
    name: string;
    description?: string;
    priceCents: number;
    capacity: number;
    maxPerOrder?: number;
  }) {
    const event = await this.requireEventManage(input.eventId, input.userId);
    const lot = await this.ticketing.findLotByIdAndEvent(input.lotId, event.id);
    if (!lot) {
      throw AppError.notFound(ErrorCodes.LOT_NOT_FOUND, "Lote não encontrado.");
    }
    if (!Number.isInteger(input.priceCents) || input.priceCents < 0) {
      throw AppError.validation("priceCents inválido.");
    }
    if (!Number.isInteger(input.capacity) || input.capacity < 1) {
      throw AppError.validation("capacity inválido.");
    }

    return this.ticketing.createOfferWithInventory({
      offerId: createId(IdPrefixes.offer),
      eventId: event.id,
      lotId: lot.id,
      name: input.name.trim(),
      description: input.description?.trim(),
      priceCents: input.priceCents,
      capacity: input.capacity,
      maxPerOrder: input.maxPerOrder ?? 10,
    });
  }

  async createReservation(input: {
    userId: string;
    eventId: string;
    items: Array<{ offerId: string; quantity: number }>;
    idempotencyKey: string;
  }) {
    if (!input.idempotencyKey) {
      throw new AppError({
        code: ErrorCodes.IDEMPOTENCY_KEY_REQUIRED,
        message: "Header Idempotency-Key é obrigatório.",
        statusCode: 400,
      });
    }

    const requestHash = this.idempotency.hashPayload({
      eventId: input.eventId,
      items: input.items,
    });
    const scope = `reservation:${input.userId}`;
    const replay = await this.idempotency.beginOrReplay({
      scope,
      key: input.idempotencyKey,
      requestHash,
    });
    if (replay.kind === "replay") {
      return { replayed: true as const, statusCode: replay.statusCode, body: replay.body };
    }

    if (input.items.length === 0) {
      throw AppError.validation("Informe ao menos um item.");
    }

    const event = await this.ticketing.findEventById(input.eventId);
    if (!event || event.status !== "PUBLISHED") {
      throw AppError.notFound(ErrorCodes.EVENT_NOT_FOUND, "Evento não disponível.");
    }

    const expiresAt = new Date(Date.now() + this.reservationTtlSeconds * 1000);
    const reservationId = createId(IdPrefixes.reservation);

    const result = await this.ticketing.createReservationWithInventory({
      reservationId,
      eventId: input.eventId,
      userId: input.userId,
      idempotencyKey: input.idempotencyKey,
      expiresAt,
      items: input.items,
    });

    await this.queues.reservationExpiration.add(
      "expire",
      { reservationId },
      {
        jobId: `reservation-expire-${reservationId}`,
        delay: this.reservationTtlSeconds * 1000,
      },
    );

    const body = {
      reservation: {
        id: result.id,
        eventId: result.eventId,
        status: result.status,
        expiresAt: result.expiresAt,
        totalCents: result.totalCents,
        currency: result.currency,
        items: result.items.map((item) => ({
          id: item.id,
          offerId: item.offerId,
          quantity: item.quantity,
          unitPriceCents: item.unitPriceCents,
        })),
      },
    };

    await this.idempotency.save({
      scope,
      key: input.idempotencyKey,
      requestHash,
      statusCode: 201,
      body,
    });

    return { replayed: false as const, statusCode: 201, body };
  }

  async cancelReservation(reservationId: string, userId: string) {
    await this.ticketing.releaseReservation(reservationId, userId, "CANCELLED");
  }

  async expireReservation(reservationId: string) {
    await this.ticketing.releaseReservation(reservationId, undefined, "EXPIRED");
  }

  private async requireEventManage(eventId: string, userId: string) {
    const event = await this.ticketing.findEventById(eventId);
    if (!event) {
      throw AppError.notFound(ErrorCodes.EVENT_NOT_FOUND, "Evento não encontrado.");
    }
    await this.organizers.requireMembership(event.organizerId, userId, [
      "OWNER",
      "MANAGER",
    ]);
    return event;
  }
}
