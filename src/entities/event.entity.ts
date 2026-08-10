import type { EventStatus } from "../db/client.js";

export type EventEntity = {
  id: string;
  organizerId: string;
  categoryId: string | null;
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
  cancelledAt: Date | null;
  finishedAt: Date | null;
  version: number;
  createdAt: Date;
  updatedAt: Date;
};

export type EventLocationView = {
  venueName: string;
  addressLine1: string;
  city: string;
  state: string;
  country: string;
};

export type EventCategoryView = {
  id: string;
  name: string;
  slug: string;
};

export type EventOfferView = {
  id: string;
  name: string;
  description: string | null;
  priceCents: number;
  currency: string;
  maxPerOrder: number;
  status: string;
  lot: { id: string; name: string };
  available: number;
};

export type EventPublicView = {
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
  location: EventLocationView | null;
  category: EventCategoryView | null;
  offers: EventOfferView[];
};

export type EventLotManageView = {
  id: string;
  name: string;
  status: string;
  startsAt: Date | null;
  endsAt: Date | null;
  offers: Array<{
    id: string;
    name: string;
    description: string | null;
    priceCents: number;
    currency: string;
    maxPerOrder: number;
    status: string;
    capacity: number;
    reserved: number;
    sold: number;
    available: number;
  }>;
};

export type EventManageView = EventPublicView & {
  lots: EventLotManageView[];
};

export type EventListItemView = {
  id: string;
  title: string;
  slug: string;
  summary: string | null;
  coverImageUrl: string | null;
  status: EventStatus;
  startsAt: Date | null;
  endsAt: Date | null;
  city: string | null;
  category: EventCategoryView | null;
};

export type EventOrganizerListItemView = {
  id: string;
  title: string;
  slug: string;
  status: EventStatus;
  startsAt: Date | null;
  endsAt: Date | null;
  createdAt: Date;
};

export function slugifyEventTitle(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 80);
}
