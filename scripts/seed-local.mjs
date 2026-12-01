import { createHash } from "node:crypto";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
// Fixed local-only identities. No HTTP endpoint accepts these tokens in cloud databases.
const directory = mkdtempSync(join(tmpdir(), "ghost-local-"));
try {
  const file = join(directory, "seed.sql"),
    time = Date.now();
  const sql = ["alice", "bob", "admin"].flatMap((name, index) => {
    const digest = createHash("sha256")
      .update("local-" + name)
      .digest("hex");
    return [
      `INSERT INTO users(id,github_id,nickname,role,created_at) VALUES ('${name}','local-${index}','${name === "alice" ? "月亮邮差" : name === "bob" ? "夜行记录员" : "彼岸管理员"}','${name === "admin" ? "admin" : "user"}',${time}) ON CONFLICT(id) DO NOTHING;`,
      `INSERT INTO sessions(token_hash,user_id,expires_at) VALUES ('${digest}','${name}',${time + 86400000}) ON CONFLICT(token_hash) DO UPDATE SET expires_at=excluded.expires_at;`,
    ];
  });
  writeFileSync(file, ["DELETE FROM rate_limits;", ...sql].join("\n"), {
    mode: 0o600,
  });
  const result = spawnSync(
    "npx",
    [
      "wrangler",
      "d1",
      "execute",
      "ghost-forum-local",
      "--local",
      "--file",
      file,
    ],
    { stdio: "inherit" },
  );
  if (result.status !== 0) process.exitCode = result.status || 1;
} finally {
  rmSync(directory, { recursive: true, force: true });
}
