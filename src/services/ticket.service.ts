import {
  AppError,
  ErrorCodes,
} from "../lib/index.js";
import type { OrganizerService } from "./organizer.service.js";
import type { TicketCheckInResult, TicketMineView } from "../entities/ticket.entity.js";
import type { TicketRepository } from "../repository/ticket.repository.js";

export class TicketService {
  constructor(
    private readonly tickets: TicketRepository,
    private readonly organizers: OrganizerService,
  ) {}

  async issueForOrder(orderId: string): Promise<void> {
    await this.tickets.issueForPaidOrder(orderId);
  }

  async listMine(userId: string): Promise<TicketMineView[]> {
    const tickets = await this.tickets.listByUser(userId, 100);

    return tickets.map((ticket) => ({
      id: ticket.id,
      status: ticket.status,
      holderName: ticket.holderName,
      issuedAt: ticket.issuedAt,
      usedAt: ticket.usedAt,
      event: {
        id: ticket.event.id,
        title: ticket.event.title,
        slug: ticket.event.slug,
        startsAt: ticket.event.startsAt,
      },
      offer: {
        id: ticket.offer.id,
        name: ticket.offer.name,
      },
      qrToken: ticket.qrToken?.tokenEncrypted ?? null,
      checkedIn: Boolean(ticket.checkin),
    }));
  }

  async checkIn(input: {
    operatorUserId: string;
    eventId: string;
    qrToken: string;
  }): Promise<TicketCheckInResult> {
    const event = await this.tickets.findEventById(input.eventId);
    if (!event) {
      throw AppError.notFound(ErrorCodes.EVENT_NOT_FOUND, "Evento não encontrado.");
    }

    await this.organizers.requireMembership(event.organizerId, input.operatorUserId, [
      "OWNER",
      "MANAGER",
      "CHECKIN",
    ]);

    const qr = await this.tickets.findQrByToken(input.qrToken);

    if (!qr || qr.ticket.eventId !== input.eventId) {
      throw AppError.notFound(ErrorCodes.TICKET_NOT_FOUND, "Ingresso não encontrado.");
    }

    if (qr.ticket.status === "USED") {
      throw AppError.conflict(
        ErrorCodes.TICKET_ALREADY_USED,
        "Ingresso já utilizado.",
      );
    }
    if (qr.ticket.status !== "VALID") {
      throw AppError.unprocessable(
        ErrorCodes.TICKET_INVALID_STATE,
        "Ingresso inválido para check-in.",
      );
    }

    const existing = await this.tickets.findCheckinByTicketId(qr.ticket.id);
    if (existing) {
      return {
        checkin: existing,
        ticket: {
          id: qr.ticket.id,
          holderName: qr.ticket.holderName,
          status: "USED",
        },
        replayed: true,
      };
    }

    const checkin = await this.tickets.markUsedAndCreateCheckin({
      ticketId: qr.ticket.id,
      eventId: input.eventId,
      operatorUserId: input.operatorUserId,
    });

    if (!checkin) {
      throw AppError.conflict(
        ErrorCodes.TICKET_ALREADY_USED,
        "Ingresso já utilizado.",
      );
    }

    return {
      checkin,
      ticket: {
        id: qr.ticket.id,
        holderName: qr.ticket.holderName,
        status: "USED",
      },
      replayed: false,
    };
  }
}
