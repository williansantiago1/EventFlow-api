import { Redis } from "ioredis";

export function createRedisConnection(redisUrl: string): Redis {
  const redis = new Redis(redisUrl, {
    maxRetriesPerRequest: null,
    enableReadyCheck: true,
    // Survive brief Docker Desktop / compose blips without killing the process.
    retryStrategy(times) {
      return Math.min(times * 200, 3000);
    },
    reconnectOnError(error) {
      const message = error.message ?? "";
      return (
        message.includes("READONLY") ||
        message.includes("Connection is closed") ||
        message.includes("ECONNRESET")
      );
    },
  });

  // ioredis emits "error" on disconnect; without a listener Node treats it as fatal.
  redis.on("error", (error) => {
    console.error("[redis]", error.message);
  });

  return redis;
}
