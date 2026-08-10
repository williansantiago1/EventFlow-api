import { createHash, randomBytes } from "node:crypto";
import type { Prisma, PrismaClient } from "../db/client.js";
import { createId, IdPrefixes } from "../lib/index.js";

type Tx = Prisma.TransactionClient;

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export class TicketRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async findEventById(eventId: string) {
    return this.prisma.event.findUnique({ where: { id: eventId } });
  }

  async listByUser(userId: string, take: number) {
    return this.prisma.ticket.findMany({
      where: { userId },
      include: {
        event: true,
        offer: true,
        qrToken: true,
        checkin: true,
      },
      orderBy: { issuedAt: "desc" },
      take,
    });
  }

  async findQrByToken(qrToken: string) {
    const tokenHash = hashToken(qrToken);
    return this.prisma.ticketQrToken.findUnique({
      where: { tokenHash },
      include: { ticket: true },
    });
  }

  async findCheckinByTicketId(ticketId: string) {
    return this.prisma.checkin.findUnique({
      where: { ticketId },
    });
  }

  async issueForPaidOrder(orderId: string): Promise<void> {
    await this.prisma.$transaction(async (tx: Tx) => {
      const order = await tx.order.findUnique({
        where: { id: orderId },
        include: {
          items: true,
          user: true,
          tickets: true,
        },
      });
      if (!order || order.status !== "PAID") {
        return;
      }
      if (order.tickets.length > 0) {
        return;
      }

      for (const item of order.items) {
        for (let i = 0; i < item.quantity; i += 1) {
          const ticketId = createId(IdPrefixes.ticket);
          const rawToken = randomBytes(24).toString("base64url");
          await tx.ticket.create({
            data: {
              id: ticketId,
              orderId: order.id,
              eventId: order.eventId,
              offerId: item.offerId,
              userId: order.userId,
              holderName: order.user.name,
              holderEmail: order.user.email,
              status: "VALID",
              qrToken: {
                create: {
                  id: createId(IdPrefixes.ticketQr),
                  tokenHash: hashToken(rawToken),
                  tokenEncrypted: rawToken,
                },
              },
            },
          });
        }
      }

      await tx.outboxEvent.create({
        data: {
          id: createId(IdPrefixes.outbox),
          aggregateType: "order",
          aggregateId: orderId,
          eventType: "tickets.issued",
          payloadJson: { orderId },
        },
      });
    });
  }

  async markUsedAndCreateCheckin(input: {
    ticketId: string;
    eventId: string;
    operatorUserId: string;
  }) {
    return this.prisma.$transaction(async (tx: Tx) => {
      const updated = await tx.ticket.updateMany({
        where: { id: input.ticketId, status: "VALID" },
        data: { status: "USED", usedAt: new Date() },
      });
      if (updated.count !== 1) {
        return null;
      }

      return tx.checkin.create({
        data: {
          id: createId(IdPrefixes.checkin),
          ticketId: input.ticketId,
          eventId: input.eventId,
          operatorId: input.operatorUserId,
          source: "scanner",
        },
      });
    });
  }
}
