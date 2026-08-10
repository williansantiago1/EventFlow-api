import type { TicketStatus } from "../db/client.js";

export type TicketEntity = {
  id: string;
  orderId: string;
  eventId: string;
  offerId: string;
  userId: string;
  holderName: string;
  holderEmail: string;
  status: TicketStatus;
  issuedAt: Date;
  usedAt: Date | null;
};

export type TicketMineView = {
  id: string;
  status: TicketStatus;
  holderName: string;
  issuedAt: Date;
  usedAt: Date | null;
  event: {
    id: string;
    title: string;
    slug: string;
    startsAt: Date | null;
  };
  offer: {
    id: string;
    name: string;
  };
  qrToken: string | null;
  checkedIn: boolean;
};

export type TicketCheckInResult = {
  checkin: {
    id: string;
    ticketId: string;
    eventId: string;
    operatorId: string;
    source: string;
    checkedInAt: Date;
    metadataJson?: unknown;
  };
  ticket: {
    id: string;
    holderName: string;
    status: "USED";
  };
  replayed: boolean;
};
