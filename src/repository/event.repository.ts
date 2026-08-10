import type { EventStatus, Prisma, PrismaClient } from "../db/client.js";
import { createId, IdPrefixes } from "../lib/index.js";
import type { EventEntity } from "../entities/event.entity.js";

type Tx = Prisma.TransactionClient;

const eventDetailInclude = {
  location: true,
  category: true,
  offers: {
    where: { status: "ACTIVE" as const },
    include: { inventory: true, lot: true },
  },
} satisfies Prisma.EventInclude;

export class EventRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async findById(id: string): Promise<EventEntity | null> {
    return this.prisma.event.findUnique({ where: { id } });
  }

  async findBySlug(slug: string): Promise<EventEntity | null> {
    return this.prisma.event.findUnique({ where: { slug } });
  }

  async findDetailById(id: string) {
    return this.prisma.event.findUnique({
      where: { id },
      include: eventDetailInclude,
    });
  }

  async findManageDetailById(id: string) {
    return this.prisma.event.findUnique({
      where: { id },
      include: {
        location: true,
        category: true,
        offers: {
          include: { inventory: true, lot: true },
          orderBy: { createdAt: "asc" },
        },
        lots: {
          orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
          include: {
            offers: {
              include: { inventory: true },
              orderBy: { createdAt: "asc" },
            },
          },
        },
      },
    });
  }

  async findPublicDetailBySlug(slug: string) {
    return this.prisma.event.findFirst({
      where: { slug, status: { in: ["PUBLISHED", "CANCELLED", "FINISHED"] } },
      include: eventDetailInclude,
    });
  }

  async listCategories() {
    return this.prisma.category.findMany({
      orderBy: { name: "asc" },
      select: { id: true, name: true, slug: true },
    });
  }

  async listPublished(input: {
    cursor?: string;
    limit: number;
    q?: string;
    city?: string;
    categorySlug?: string;
  }) {
    const q = input.q?.trim();
    const city = input.city?.trim();
    const categorySlug = input.categorySlug?.trim();

    return this.prisma.event.findMany({
      where: {
        status: "PUBLISHED",
        ...(q
          ? {
              OR: [
                { title: { contains: q, mode: "insensitive" } },
                { summary: { contains: q, mode: "insensitive" } },
                { location: { city: { contains: q, mode: "insensitive" } } },
                { category: { name: { contains: q, mode: "insensitive" } } },
              ],
            }
          : {}),
        ...(city
          ? { location: { city: { equals: city, mode: "insensitive" } } }
          : {}),
        ...(categorySlug ? { category: { slug: categorySlug } } : {}),
        ...(input.cursor ? { id: { lt: input.cursor } } : {}),
      },
      include: { location: true, category: true },
      orderBy: [{ startsAt: "asc" }, { id: "desc" }],
      take: input.limit,
    });
  }

  async listByOrganizer(organizerId: string, take: number) {
    return this.prisma.event.findMany({
      where: { organizerId },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take,
    });
  }

  async createWithDetails(input: {
    eventId: string;
    organizerId: string;
    categoryId?: string;
    title: string;
    slug: string;
    summary?: string;
    description?: string;
    coverImageUrl?: string;
    timezone: string;
    startsAt?: Date;
    endsAt?: Date;
    location?: {
      venueName: string;
      addressLine1: string;
      addressLine2?: string;
      city: string;
      state: string;
      country?: string;
      postalCode?: string;
    };
  }): Promise<void> {
    await this.prisma.$transaction(async (tx: Tx) => {
      await tx.event.create({
        data: {
          id: input.eventId,
          organizerId: input.organizerId,
          categoryId: input.categoryId,
          title: input.title,
          slug: input.slug,
          summary: input.summary,
          description: input.description,
          coverImageUrl: input.coverImageUrl,
          timezone: input.timezone,
          startsAt: input.startsAt,
          endsAt: input.endsAt,
        },
      });

      if (input.location) {
        await tx.eventLocation.create({
          data: {
            id: createId(IdPrefixes.location),
            eventId: input.eventId,
            venueName: input.location.venueName,
            addressLine1: input.location.addressLine1,
            addressLine2: input.location.addressLine2,
            city: input.location.city,
            state: input.location.state,
            country: input.location.country ?? "BR",
            postalCode: input.location.postalCode,
          },
        });
      }

      await tx.outboxEvent.create({
        data: {
          id: createId(IdPrefixes.outbox),
          aggregateType: "event",
          aggregateId: input.eventId,
          eventType: "event.created",
          payloadJson: { eventId: input.eventId, organizerId: input.organizerId },
        },
      });
    });
  }

  async update(
    eventId: string,
    data: {
      title?: string;
      summary?: string;
      description?: string;
      coverImageUrl?: string;
      startsAt?: Date | null;
      endsAt?: Date | null;
    },
  ): Promise<void> {
    await this.prisma.event.update({
      where: { id: eventId },
      data: {
        ...data,
        version: { increment: 1 },
      },
    });
  }

  async transitionWithOutbox(input: {
    eventId: string;
    from: EventStatus;
    to: EventStatus;
    publishedAt: Date | null;
    cancelledAt: Date | null;
    finishedAt: Date | null;
  }): Promise<void> {
    const now = new Date();
    await this.prisma.$transaction(async (tx: Tx) => {
      await tx.event.update({
        where: { id: input.eventId },
        data: {
          status: input.to,
          publishedAt: input.to === "PUBLISHED" ? now : input.publishedAt,
          cancelledAt: input.to === "CANCELLED" ? now : input.cancelledAt,
          finishedAt: input.to === "FINISHED" ? now : input.finishedAt,
          version: { increment: 1 },
        },
      });
      await tx.outboxEvent.create({
        data: {
          id: createId(IdPrefixes.outbox),
          aggregateType: "event",
          aggregateId: input.eventId,
          eventType: `event.${input.to.toLowerCase()}`,
          payloadJson: { eventId: input.eventId, from: input.from, to: input.to },
        },
      });
    });
  }
}
