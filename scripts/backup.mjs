import { spawnSync } from "node:child_process";
import { sanitizeExportLog } from "./backup-log.mjs";
import { resolve, dirname } from "node:path";
import { mkdirSync, existsSync, chmodSync } from "node:fs";
const [environment, output] = process.argv.slice(2);
if (!["local", "preview", "production"].includes(environment) || !output) {
  console.error(
    "Usage: npm run backup -- local|preview|production /absolute/private/location/backup.sql",
  );
  process.exit(1);
}
const target = resolve(output),
  root = resolve(".");
if (
  !output.startsWith("/") ||
  target === root ||
  target.startsWith(root + "/")
) {
  console.error("Backup must be an absolute path outside this repository.");
  process.exit(1);
}
if (existsSync(target)) {
  console.error("Refusing to overwrite existing backup.");
  process.exit(1);
}
mkdirSync(dirname(target), { recursive: true, mode: 0o700 });
const args = [
  "wrangler",
  "d1",
  "export",
  environment === "local" ? "ghost-forum-local" : "DB",
  ...(environment === "local"
    ? ["--local"]
    : ["--remote", "--env", environment]),
  "--output",
  target,
];
const result = spawnSync("npx", args, {
  encoding: "utf8",
  stdio: ["inherit", "pipe", "pipe"],
});
if (result.stdout) process.stdout.write(sanitizeExportLog(result.stdout));
if (result.stderr) process.stderr.write(sanitizeExportLog(result.stderr));
if (existsSync(target)) chmodSync(target, 0o600);
process.exitCode = result.status ?? 1;
