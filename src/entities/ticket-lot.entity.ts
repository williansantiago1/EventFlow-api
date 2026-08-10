export type TicketLotEntity = {
  id: string;
  eventId: string;
  name: string;
  status: "DRAFT" | "ACTIVE" | "CLOSED";
  startsAt: Date | null;
  endsAt: Date | null;
  sortOrder: number;
  createdAt: Date;
  updatedAt: Date;
};

export type OfferEntity = {
  id: string;
  eventId: string;
  lotId: string;
  name: string;
  description: string | null;
  priceCents: number;
  currency: string;
  status: "DRAFT" | "ACTIVE" | "CLOSED";
  maxPerOrder: number;
  salesStartsAt: Date | null;
  salesEndsAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

export type InventoryEntity = {
  id: string;
  offerId: string;
  capacity: number;
  reserved: number;
  sold: number;
  version: number;
  updatedAt: Date;
};

export type ReservationEntity = {
  id: string;
  eventId: string;
  userId: string;
  status: "ACTIVE" | "CONFIRMED" | "CANCELLED" | "EXPIRED";
  expiresAt: Date;
  confirmedAt: Date | null;
  cancelledAt: Date | null;
  expiredAt: Date | null;
  idempotencyKey: string;
  totalCents: number;
  currency: string;
  createdAt: Date;
  updatedAt: Date;
};

export type ReservationItemEntity = {
  id: string;
  reservationId: string;
  offerId: string;
  quantity: number;
  unitPriceCents: number;
  currency: string;
};

export type EventRef = {
  id: string;
  organizerId: string;
  status: string;
};

export type OfferWithInventory = OfferEntity & {
  inventory: InventoryEntity | null;
};

export type OfferWithInventoryAndLot = OfferEntity & {
  inventory: InventoryEntity | null;
  lot: TicketLotEntity;
};

export type ReservationWithItems = ReservationEntity & {
  items: ReservationItemEntity[];
};
