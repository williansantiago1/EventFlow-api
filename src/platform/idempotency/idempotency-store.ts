import { createHash } from "node:crypto";
import type { PrismaClient } from "../../db/client.js";
import { AppError, ErrorCodes, createId, IdPrefixes } from "../../lib/index.js";

export class IdempotencyStore {
  constructor(private readonly prisma: PrismaClient) {}

  hashPayload(payload: unknown): string {
    return createHash("sha256").update(JSON.stringify(payload)).digest("hex");
  }

  async beginOrReplay(params: {
    scope: string;
    key: string;
    requestHash: string;
  }): Promise<{ kind: "replay"; statusCode: number; body: unknown } | { kind: "proceed" }> {
    const existing = await this.prisma.idempotencyRecord.findUnique({
      where: {
        scope_key: {
          scope: params.scope,
          key: params.key,
        },
      },
    });

    if (!existing) {
      return { kind: "proceed" };
    }

    if (existing.expiresAt.getTime() < Date.now()) {
      await this.prisma.idempotencyRecord.delete({ where: { id: existing.id } });
      return { kind: "proceed" };
    }

    if (existing.requestHash !== params.requestHash) {
      throw AppError.conflict(
        ErrorCodes.IDEMPOTENCY_KEY_REUSED,
        "Idempotency-Key já foi usada com outro payload.",
      );
    }

    return {
      kind: "replay",
      statusCode: existing.statusCode,
      body: existing.responseJson,
    };
  }

  async save(params: {
    scope: string;
    key: string;
    requestHash: string;
    statusCode: number;
    body: unknown;
    ttlSeconds?: number;
  }): Promise<void> {
    const ttlSeconds = params.ttlSeconds ?? 86_400;
    const expiresAt = new Date(Date.now() + ttlSeconds * 1000);
    await this.prisma.idempotencyRecord.upsert({
      where: {
        scope_key: {
          scope: params.scope,
          key: params.key,
        },
      },
      create: {
        id: createId(IdPrefixes.idempotency),
        scope: params.scope,
        key: params.key,
        requestHash: params.requestHash,
        statusCode: params.statusCode,
        responseJson: params.body as object,
        expiresAt,
      },
      update: {
        requestHash: params.requestHash,
        statusCode: params.statusCode,
        responseJson: params.body as object,
        expiresAt,
      },
    });
  }
}
