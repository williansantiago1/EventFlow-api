import { existsSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { config as loadEnv } from "dotenv";

const apiDir = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const rootEnv = resolve(apiDir, ".env");
if (existsSync(rootEnv)) {
  loadEnv({ path: rootEnv, override: true });
}

const args = process.argv.slice(2);
const result = spawnSync("npx", ["prisma", ...args], {
  stdio: "inherit",
  cwd: apiDir,
  env: process.env,
  shell: true,
});

process.exit(result.status ?? 1);
