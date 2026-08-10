import type { OrganizerMemberRole, Prisma, PrismaClient } from "../db/client.js";
import { createId, IdPrefixes } from "../lib/index.js";
import type { OrganizerEntity, OrganizerMemberEntity } from "../entities/organizer.entity.js";

type Tx = Prisma.TransactionClient;

export class OrganizerRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async findBySlug(slug: string): Promise<OrganizerEntity | null> {
    return this.prisma.organizer.findUnique({ where: { slug } });
  }

  async findById(id: string): Promise<OrganizerEntity | null> {
    return this.prisma.organizer.findUnique({ where: { id } });
  }

  async findByIdOrThrow(id: string): Promise<OrganizerEntity> {
    return this.prisma.organizer.findUniqueOrThrow({ where: { id } });
  }

  async findActiveMembership(
    organizerId: string,
    userId: string,
    roles: OrganizerMemberRole[],
  ): Promise<OrganizerMemberEntity | null> {
    return this.prisma.organizerMember.findFirst({
      where: {
        organizerId,
        userId,
        status: "ACTIVE",
        role: { in: roles },
      },
    });
  }

  async listMembershipsWithOrganizer(userId: string, take: number) {
    return this.prisma.organizerMember.findMany({
      where: { userId, status: "ACTIVE" },
      include: { organizer: true },
      orderBy: { createdAt: "desc" },
      take,
    });
  }

  async listActiveMembers(organizerId: string) {
    return this.prisma.organizerMember.findMany({
      where: { organizerId, status: "ACTIVE" },
      include: { user: true },
      orderBy: { createdAt: "asc" },
    });
  }

  async findUserByEmail(email: string) {
    return this.prisma.user.findUnique({
      where: { email: email.trim().toLowerCase() },
    });
  }

  async findMembershipByOrganizerAndUser(organizerId: string, userId: string) {
    return this.prisma.organizerMember.findUnique({
      where: {
        organizerId_userId: { organizerId, userId },
      },
    });
  }

  async createOrganizerWithOwner(input: {
    organizerId: string;
    userId: string;
    name: string;
    slug: string;
    description?: string;
  }): Promise<void> {
    await this.prisma.$transaction(async (tx: Tx) => {
      await tx.organizer.create({
        data: {
          id: input.organizerId,
          ownerUserId: input.userId,
          name: input.name,
          slug: input.slug,
          description: input.description,
        },
      });
      await tx.organizerMember.create({
        data: {
          id: createId(IdPrefixes.organizerMember),
          organizerId: input.organizerId,
          userId: input.userId,
          role: "OWNER",
        },
      });
      await tx.auditLog.create({
        data: {
          id: createId(IdPrefixes.audit),
          actorUserId: input.userId,
          action: "organizer.create",
          entityType: "organizer",
          entityId: input.organizerId,
        },
      });
    });
  }

  async createMember(input: {
    organizerId: string;
    userId: string;
    role: OrganizerMemberRole;
  }) {
    return this.prisma.organizerMember.create({
      data: {
        id: createId(IdPrefixes.organizerMember),
        organizerId: input.organizerId,
        userId: input.userId,
        role: input.role,
      },
    });
  }

  async reactivateMember(
    memberId: string,
    role: OrganizerMemberRole,
  ): Promise<OrganizerMemberEntity> {
    return this.prisma.organizerMember.update({
      where: { id: memberId },
      data: { status: "ACTIVE", role },
    });
  }
}
