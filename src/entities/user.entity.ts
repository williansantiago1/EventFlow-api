import type { OrganizerMemberRole, UserStatus } from "../db/client.js";

export type UserEntity = {
  id: string;
  email: string;
  name: string;
  status: UserStatus;
  emailVerifiedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

export type UserPublicView = {
  id: string;
  email: string;
  name: string;
};

export type UserMembershipView = {
  organizerId: string;
  name: string;
  slug: string;
  role: OrganizerMemberRole;
};

export type UserMeView = {
  id: string;
  email: string;
  name: string;
  status: UserStatus;
  emailVerifiedAt: Date | null;
  createdAt: Date;
  memberships: UserMembershipView[];
};

export type SessionEntity = {
  id: string;
  userId: string;
  refreshTokenHash: string;
  userAgent: string | null;
  ipAddress: string | null;
  expiresAt: Date;
  revokedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

export type AuthSessionResult = {
  user: UserPublicView;
  accessToken: string;
  refreshToken: string;
  sessionId: string;
};

export type SessionContextView = {
  user: UserPublicView;
  memberships: UserMembershipView[];
};
