import { PrismaClient, type Prisma } from "@prisma/client";

export type { PrismaClient } from "@prisma/client";
export * from "@prisma/client";

declare global {
  // eslint-disable-next-line no-var
  var __eventflowPrisma: PrismaClient | undefined;
}

export function createPrismaClient(databaseUrl?: string): PrismaClient {
  const options: Prisma.PrismaClientOptions = {
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  };

  if (databaseUrl) {
    options.datasources = {
      db: { url: databaseUrl },
    };
  }

  return new PrismaClient(options);
}

export function getPrismaClient(databaseUrl?: string): PrismaClient {
  if (process.env.NODE_ENV === "production") {
    return createPrismaClient(databaseUrl);
  }
  globalThis.__eventflowPrisma ??= createPrismaClient(databaseUrl);
  return globalThis.__eventflowPrisma;
}
