import fs from "node:fs";
import { parse } from "jsonc-parser";
const [kind, environment = "production"] = process.argv.slice(2);
function assert(ok, message) {
  if (!ok) {
    console.error(message);
    process.exit(1);
  }
}
function https(value) {
  try {
    const url = new URL(value);
    return (
      url.protocol === "https:" &&
      !url.username &&
      !url.password &&
      !/replace|localhost|127\.0\.0\.1/i.test(url.hostname)
    );
  } catch {
    return false;
  }
}
if (kind === "frontend") {
  assert(
    https(process.env.VITE_API_URL),
    "Set a valid HTTPS VITE_API_URL repository variable before publishing.",
  );
  assert(
    process.env.VITE_TURNSTILE_SITE_KEY &&
      !process.env.VITE_TURNSTILE_SITE_KEY.includes("REPLACE"),
    "Set VITE_TURNSTILE_SITE_KEY before publishing.",
  );
} else if (kind === "worker") {
  assert(
    ["production", "preview"].includes(environment),
    "Choose production or preview.",
  );
  const config = parse(fs.readFileSync("wrangler.jsonc", "utf8"), [], {
    allowTrailingComma: true,
  }).env[environment];
  assert(
    config?.vars?.MODE === "production",
    "Cloud environments must use MODE=production.",
  );
  assert(
    https(config.vars.SITE_URL),
    "Replace SITE_URL with the actual website URL.",
  );
  assert(
    config.vars.ALLOWED_ORIGINS === new URL(config.vars.SITE_URL).origin,
    "ALLOWED_ORIGINS must exactly match SITE_URL origin.",
  );
  assert(
    config.vars.TURNSTILE_HOSTNAME === new URL(config.vars.SITE_URL).hostname,
    "TURNSTILE_HOSTNAME must match site hostname.",
  );
  assert(
    config.d1_databases?.every(
      (d) =>
        /^[a-f0-9-]{36}$/.test(d.database_id) &&
        !d.database_id.startsWith("00000000"),
    ),
    "Replace D1 database_id with the real environment database ID.",
  );
  const other = environment === "production" ? "preview" : "production";
  assert(
    config.d1_databases[0].database_id !==
      parse(fs.readFileSync("wrangler.jsonc", "utf8"), [], {
        allowTrailingComma: true,
      }).env[other].d1_databases[0].database_id,
    "Production and preview databases must differ.",
  );
  assert(
    process.env.CLOUDFLARE_API_TOKEN && process.env.CLOUDFLARE_ACCOUNT_ID,
    "Set scoped CLOUDFLARE_API_TOKEN and account ID.",
  );
} else {
  assert(
    false,
    "Usage: node scripts/check-production.mjs frontend|worker [production|preview]",
  );
}
console.log("Production configuration checks passed.");
