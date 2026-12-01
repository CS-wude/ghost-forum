import { it, expect } from "vitest";
import { sanitizeExportLog } from "../../scripts/backup-log.mjs";
it("does not expose temporary signed backup URLs in console output", () => {
  const text =
    "Export ready: https://storage.example/private.sql?X-Amz-Signature=secret\nDownloaded /private/backup.sql";
  const safe = sanitizeExportLog(text);
  expect(safe).not.toContain("X-Amz-Signature");
  expect(safe).not.toContain("secret");
  expect(safe).toContain("/private/backup.sql");
});
