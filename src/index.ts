import { parseApiEnvironment } from "./config/index.js";
import { createContainer } from "./composition-root.js";
import { createApp } from "./create-app.js";
import { loadDotEnv } from "./load-env.js";

async function main(): Promise<void> {
  loadDotEnv();
  const env = parseApiEnvironment();
  const container = createContainer(env);
  const app = await createApp(container);

  const shutdown = async (signal: string) => {
    app.log.info({ signal }, "shutting down api");
    await app.close();
    await container.dispose();
    process.exit(0);
  };

  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));

  // Redis/ioredis can surface close races as uncaught errors; keep the API up.
  process.on("uncaughtException", (error) => {
    if (error.message?.includes("Connection is closed")) {
      app.log.error({ err: error }, "redis connection closed (ignored)");
      return;
    }
    console.error(error);
    process.exit(1);
  });
  process.on("unhandledRejection", (reason) => {
    const message =
      reason instanceof Error ? reason.message : String(reason ?? "");
    if (message.includes("Connection is closed")) {
      app.log.error({ err: reason }, "redis rejection (ignored)");
      return;
    }
    console.error(reason);
  });

  await app.listen({ host: env.API_HOST, port: env.API_PORT });
  app.log.info(`EventFlow API listening on ${env.API_HOST}:${env.API_PORT}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
