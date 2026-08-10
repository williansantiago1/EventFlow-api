import type { EventStatus } from "../db/client.js";
import {
  AppError,
  ErrorCodes,
  createId,
  IdPrefixes,
  normalizeLimit,
  paginateItems,
} from "../lib/index.js";
import { assertEventTransition } from "../entities/event-transitions.js";
import type { OrganizerService } from "./organizer.service.js";
import {
  slugifyEventTitle,
  type EventManageView,
  type EventPublicView,
} from "../entities/event.entity.js";
import type { EventRepository } from "../repository/event.repository.js";

export class EventService {
  constructor(
    private readonly events: EventRepository,
    private readonly organizers: OrganizerService,
  ) {}

  async create(input: {
    userId: string;
    organizerId: string;
    title: string;
    summary?: string;
    description?: string;
    coverImageUrl?: string;
    timezone?: string;
    startsAt?: string;
    endsAt?: string;
    categoryId?: string;
    location?: {
      venueName: string;
      addressLine1: string;
      addressLine2?: string;
      city: string;
      state: string;
      country?: string;
      postalCode?: string;
    };
  }) {
    await this.organizers.requireMembership(input.organizerId, input.userId, [
      "OWNER",
      "MANAGER",
    ]);

    let slug = slugifyEventTitle(input.title);
    const clash = await this.events.findBySlug(slug);
    if (clash) {
      slug = `${slug}-${ulidSuffix()}`;
    }

    const eventId = createId(IdPrefixes.event);
    await this.events.createWithDetails({
      eventId,
      organizerId: input.organizerId,
      categoryId: input.categoryId,
      title: input.title.trim(),
      slug,
      summary: input.summary?.trim(),
      description: input.description?.trim(),
      coverImageUrl: input.coverImageUrl,
      timezone: input.timezone ?? "America/Sao_Paulo",
      startsAt: input.startsAt ? new Date(input.startsAt) : undefined,
      endsAt: input.endsAt ? new Date(input.endsAt) : undefined,
      location: input.location,
    });

    return this.getById(eventId, input.userId);
  }

  async update(
    eventId: string,
    userId: string,
    patch: {
      title?: string;
      summary?: string;
      description?: string;
      coverImageUrl?: string;
      startsAt?: string | null;
      endsAt?: string | null;
    },
  ) {
    const event = await this.events.findById(eventId);
    if (!event) {
      throw AppError.notFound(ErrorCodes.EVENT_NOT_FOUND, "Evento não encontrado.");
    }
    await this.organizers.requireMembership(event.organizerId, userId, [
      "OWNER",
      "MANAGER",
    ]);
    if (event.status !== "DRAFT" && event.status !== "PUBLISHED") {
      throw AppError.unprocessable(
        ErrorCodes.EVENT_INVALID_TRANSITION,
        "Evento não pode ser editado neste estado.",
      );
    }

    await this.events.update(eventId, {
      title: patch.title?.trim(),
      summary: patch.summary?.trim(),
      description: patch.description?.trim(),
      coverImageUrl: patch.coverImageUrl,
      startsAt:
        patch.startsAt === undefined
          ? undefined
          : patch.startsAt
            ? new Date(patch.startsAt)
            : null,
      endsAt:
        patch.endsAt === undefined
          ? undefined
          : patch.endsAt
            ? new Date(patch.endsAt)
            : null,
    });

    return this.getById(eventId, userId);
  }

  async transition(eventId: string, userId: string, to: EventStatus) {
    const event = await this.events.findById(eventId);
    if (!event) {
      throw AppError.notFound(ErrorCodes.EVENT_NOT_FOUND, "Evento não encontrado.");
    }
    await this.organizers.requireMembership(event.organizerId, userId, [
      "OWNER",
      "MANAGER",
    ]);
    assertEventTransition(event.status, to);

    await this.events.transitionWithOutbox({
      eventId,
      from: event.status,
      to,
      publishedAt: event.publishedAt,
      cancelledAt: event.cancelledAt,
      finishedAt: event.finishedAt,
    });

    return this.getById(eventId, userId);
  }

  async getById(eventId: string, userId?: string): Promise<EventPublicView> {
    const event = await this.events.findDetailById(eventId);
    if (!event) {
      throw AppError.notFound(ErrorCodes.EVENT_NOT_FOUND, "Evento não encontrado.");
    }

    if (event.status !== "PUBLISHED") {
      if (!userId) {
        throw AppError.notFound(ErrorCodes.EVENT_NOT_FOUND, "Evento não encontrado.");
      }
      await this.organizers.requireMembership(event.organizerId, userId, [
        "OWNER",
        "MANAGER",
        "CHECKIN",
      ]);
    }

    return this.toPublic(event);
  }

  async getManageById(eventId: string, userId: string): Promise<EventManageView> {
    const event = await this.events.findManageDetailById(eventId);
    if (!event) {
      throw AppError.notFound(ErrorCodes.EVENT_NOT_FOUND, "Evento não encontrado.");
    }

    await this.organizers.requireMembership(event.organizerId, userId, [
      "OWNER",
      "MANAGER",
      "CHECKIN",
    ]);

    const publicView = this.toPublic(event);
    return {
      ...publicView,
      lots: event.lots.map((lot) => ({
        id: lot.id,
        name: lot.name,
        status: lot.status,
        startsAt: lot.startsAt,
        endsAt: lot.endsAt,
        offers: lot.offers.map((offer) => {
          const capacity = offer.inventory?.capacity ?? 0;
          const reserved = offer.inventory?.reserved ?? 0;
          const sold = offer.inventory?.sold ?? 0;
          return {
            id: offer.id,
            name: offer.name,
            description: offer.description,
            priceCents: offer.priceCents,
            currency: offer.currency,
            maxPerOrder: offer.maxPerOrder,
            status: offer.status,
            capacity,
            reserved,
            sold,
            available: capacity - reserved - sold,
          };
        }),
      })),
    };
  }

  async getBySlug(slug: string): Promise<EventPublicView> {
    const event = await this.events.findPublicDetailBySlug(slug);
    if (!event) {
      throw AppError.notFound(ErrorCodes.EVENT_NOT_FOUND, "Evento não encontrado.");
    }
    return this.toPublic(event);
  }

  async listCategories() {
    return this.events.listCategories();
  }

  async listPublic(input: {
    cursor?: string;
    limit?: number;
    q?: string;
    city?: string;
    categorySlug?: string;
  }) {
    const take = normalizeLimit(input.limit);
    const events = await this.events.listPublished({
      cursor: input.cursor,
      limit: take + 1,
      q: input.q,
      city: input.city,
      categorySlug: input.categorySlug,
    });

    return paginateItems(
      events.map((event) => ({
        id: event.id,
        title: event.title,
        slug: event.slug,
        summary: event.summary,
        coverImageUrl: event.coverImageUrl,
        status: event.status,
        startsAt: event.startsAt,
        endsAt: event.endsAt,
        city: event.location?.city ?? null,
        category: event.category
          ? { id: event.category.id, name: event.category.name, slug: event.category.slug }
          : null,
      })),
      take,
      (item) => item.id,
    );
  }

  async listForOrganizer(organizerId: string, userId: string, limit?: number) {
    await this.organizers.requireMembership(organizerId, userId, [
      "OWNER",
      "MANAGER",
      "CHECKIN",
    ]);
    const take = normalizeLimit(limit);
    const events = await this.events.listByOrganizer(organizerId, take + 1);
    return paginateItems(
      events.map((event) => ({
        id: event.id,
        title: event.title,
        slug: event.slug,
        status: event.status,
        startsAt: event.startsAt,
        endsAt: event.endsAt,
        createdAt: event.createdAt,
      })),
      take,
      (item) => item.id,
    );
  }

  private toPublic(event: {
    id: string;
    organizerId: string;
    title: string;
    slug: string;
    summary: string | null;
    description: string | null;
    coverImageUrl: string | null;
    status: EventStatus;
    timezone: string;
    startsAt: Date | null;
    endsAt: Date | null;
    publishedAt: Date | null;
    location: {
      venueName: string;
      addressLine1: string;
      city: string;
      state: string;
      country: string;
    } | null;
    category: { id: string; name: string; slug: string } | null;
    offers?: Array<{
      id: string;
      name: string;
      description: string | null;
      priceCents: number;
      currency: string;
      maxPerOrder: number;
      status: string;
      inventory: { capacity: number; reserved: number; sold: number } | null;
      lot: { id: string; name: string };
    }>;
  }): EventPublicView {
    return {
      id: event.id,
      organizerId: event.organizerId,
      title: event.title,
      slug: event.slug,
      summary: event.summary,
      description: event.description,
      coverImageUrl: event.coverImageUrl,
      status: event.status,
      timezone: event.timezone,
      startsAt: event.startsAt,
      endsAt: event.endsAt,
      publishedAt: event.publishedAt,
      location: event.location,
      category: event.category,
      offers: (event.offers ?? []).map((offer) => ({
        id: offer.id,
        name: offer.name,
        description: offer.description,
        priceCents: offer.priceCents,
        currency: offer.currency,
        maxPerOrder: offer.maxPerOrder,
        status: offer.status,
        lot: offer.lot,
        available: offer.inventory
          ? offer.inventory.capacity - offer.inventory.reserved - offer.inventory.sold
          : 0,
      })),
    };
  }
}

function ulidSuffix(): string {
  return Math.random().toString(36).slice(2, 8);
}
