import { existsSync } from "node:fs";
import { resolve } from "node:path";

import { config as loadEnv } from "dotenv";
import { defineConfig } from "vitest/config";

const rootEnv = resolve(__dirname, ".env");
if (existsSync(rootEnv)) {
  loadEnv({ path: rootEnv, override: true });
}

export default defineConfig({
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
});
