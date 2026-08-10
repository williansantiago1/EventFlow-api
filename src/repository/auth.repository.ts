import { createHash } from "node:crypto";
import type { PrismaClient } from "../db/client.js";
import type { SessionEntity } from "../entities/user.entity.js";

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export class AuthRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async findActiveSessionByRefreshToken(refreshToken: string) {
    const tokenHash = hashToken(refreshToken);
    return this.prisma.session.findFirst({
      where: {
        refreshTokenHash: tokenHash,
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
      include: { user: true },
    });
  }

  async revokeSession(sessionId: string): Promise<void> {
    await this.prisma.session.update({
      where: { id: sessionId },
      data: { revokedAt: new Date() },
    });
  }

  async revokeActiveSession(sessionId: string): Promise<void> {
    await this.prisma.session.updateMany({
      where: { id: sessionId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  async createSession(input: {
    sessionId: string;
    userId: string;
    refreshToken: string;
    userAgent?: string;
    ipAddress?: string;
    expiresAt: Date;
  }): Promise<SessionEntity> {
    return this.prisma.session.create({
      data: {
        id: input.sessionId,
        userId: input.userId,
        refreshTokenHash: hashToken(input.refreshToken),
        userAgent: input.userAgent,
        ipAddress: input.ipAddress,
        expiresAt: input.expiresAt,
      },
    });
  }
}
