import type { PrismaClient } from "../db/client.js";

export type FailedJobEntity = {
  id: string;
  queueName: string;
  jobId: string | null;
  jobName: string;
  payloadJson: unknown;
  errorMessage: string;
  attempts: number;
  failedAt: Date;
  resolvedAt: Date | null;
};

export class FailedJobRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async listRecent(take = 100): Promise<FailedJobEntity[]> {
    return this.prisma.failedJob.findMany({
      orderBy: { failedAt: "desc" },
      take,
    });
  }

  async findById(id: string): Promise<FailedJobEntity | null> {
    return this.prisma.failedJob.findUnique({ where: { id } });
  }

  async markResolved(id: string): Promise<FailedJobEntity> {
    return this.prisma.failedJob.update({
      where: { id },
      data: { resolvedAt: new Date() },
    });
  }
}
