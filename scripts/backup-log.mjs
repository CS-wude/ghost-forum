// Wrangler export logs contain a one-hour signed URL to the private SQL dump.
export function sanitizeExportLog(value) {
  return value.replace(/https:\/\/[^\s]+/g, "[download URL redacted]");
}
