import type { OrganizerMemberRole } from "../db/client.js";

export type OrganizerEntity = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  ownerUserId: string;
  createdAt: Date;
  updatedAt: Date;
};

export type OrganizerMemberEntity = {
  id: string;
  organizerId: string;
  userId: string;
  role: OrganizerMemberRole;
  status: "ACTIVE" | "REMOVED";
  createdAt: Date;
};

export type OrganizerWithRole = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  role: OrganizerMemberRole;
  createdAt: Date;
  updatedAt?: Date;
};

export type OrganizerMemberView = {
  id: string;
  userId: string;
  email: string;
  name: string;
  role: OrganizerMemberRole;
  createdAt?: Date;
};

export function slugifyOrganizerName(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 80);
}
