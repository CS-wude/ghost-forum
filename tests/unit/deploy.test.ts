import { it, expect } from "vitest";
import { spawnSync } from "node:child_process";
it("reads JSONC configs with trailing commas before validating deployment values", () => {
  const result = spawnSync(
    process.execPath,
    ["scripts/check-production.mjs", "worker", "preview"],
    { encoding: "utf8" },
  );
  expect(result.status).toBe(1);
  expect(result.stderr).toContain("Replace SITE_URL");
  expect(result.stderr).not.toContain("SyntaxError");
});
