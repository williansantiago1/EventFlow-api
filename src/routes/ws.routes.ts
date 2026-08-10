import type { FastifyInstance } from "fastify";
import websocket from "@fastify/websocket";
import {
  DOMAIN_EVENTS_CHANNEL,
  createRedisConnection,
  type Redis,
} from "../queue/index.js";

/**
 * WebSocket gateway that forwards Redis domain-events to connected clients.
 *
 * Optional query filters (`?organizerId=` / `?eventId=`) are accepted for client
 * convenience. For MVP the server still forwards all channel messages; clients
 * should filter locally when those query params are set.
 */
export async function registerWsRoutes(
  app: FastifyInstance,
  deps: { redisUrl: string },
): Promise<void> {
  await app.register(websocket);

  app.get(
    "/api/v1/ws",
    { websocket: true },
    (socket, request) => {
      const query = request.query as {
        organizerId?: string;
        eventId?: string;
      };
      // Documented for clients; server fan-out remains unfiltered in MVP.
      void query.organizerId;
      void query.eventId;

      let subscriber: Redis | null = null;

      const onMessage = (_channel: string, message: string) => {
        if (socket.readyState === socket.OPEN) {
          socket.send(message);
        }
      };

      const onError = (error: Error) => {
        request.log.error({ err: error }, "ws redis subscriber error");
      };

      const cleanup = () => {
        const sub = subscriber;
        subscriber = null;
        if (!sub) return;
        sub.off("message", onMessage);
        sub.off("error", onError);
        // Keep the default error listener from createRedisConnection while closing.
        void sub.quit().catch(() => {
          try {
            sub.disconnect();
          } catch {
            // ignore close races
          }
        });
      };

      try {
        subscriber = createRedisConnection(deps.redisUrl);
        subscriber.on("message", onMessage);
        subscriber.on("error", onError);
        void subscriber.subscribe(DOMAIN_EVENTS_CHANNEL).catch((error: unknown) => {
          request.log.error({ err: error }, "ws redis subscribe failed");
          cleanup();
          socket.close();
        });
      } catch (error) {
        request.log.error({ err: error }, "failed to start ws redis subscriber");
        cleanup();
        socket.close();
        return;
      }

      socket.on("close", cleanup);
      socket.on("error", cleanup);
    },
  );
}
