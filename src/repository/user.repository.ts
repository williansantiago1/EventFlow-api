import type { Prisma, PrismaClient } from "../db/client.js";
import { createId, IdPrefixes } from "../lib/index.js";
import type { UserEntity } from "../entities/user.entity.js";

type Tx = Prisma.TransactionClient;

export class UserRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async findByEmail(email: string): Promise<UserEntity | null> {
    return this.prisma.user.findUnique({ where: { email } });
  }

  async findById(id: string): Promise<UserEntity | null> {
    return this.prisma.user.findUnique({ where: { id } });
  }

  async findByEmailWithCredential(email: string) {
    return this.prisma.user.findUnique({
      where: { email },
      include: { credential: true },
    });
  }

  async createWithCredential(input: {
    userId: string;
    email: string;
    name: string;
    passwordHash: string;
  }): Promise<void> {
    await this.prisma.$transaction(async (tx: Tx) => {
      await tx.user.create({
        data: {
          id: input.userId,
          email: input.email,
          name: input.name,
        },
      });
      await tx.credential.create({
        data: {
          id: createId(IdPrefixes.credential),
          userId: input.userId,
          passwordHash: input.passwordHash,
        },
      });
      await tx.auditLog.create({
        data: {
          id: createId(IdPrefixes.audit),
          actorUserId: input.userId,
          action: "auth.register",
          entityType: "user",
          entityId: input.userId,
        },
      });
    });
  }

  async listMemberships(userId: string) {
    return this.prisma.organizerMember.findMany({
      where: { userId, status: "ACTIVE" },
      include: { organizer: true },
      orderBy: { createdAt: "desc" },
    });
  }
}
