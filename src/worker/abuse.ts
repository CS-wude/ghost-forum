import type { Ctx, Bindings } from "./env";
import { AppError } from "../shared/validation";
import { hash, now } from "./db";
export async function limit(
  c: Ctx,
  scope: string,
  subject: string,
  maximum: number,
  windowMs: number,
) {
  const bucket = Math.floor(now() / windowMs);
  const key = `${scope}:${await hash(subject)}:${bucket}`;
  const row = await c.env.DB.prepare(
    "INSERT INTO rate_limits(key,count,expires_at) VALUES (?,1,?) ON CONFLICT(key) DO UPDATE SET count=count+1 WHERE rate_limits.count<? RETURNING count",
  )
    .bind(key, (bucket + 2) * windowMs, maximum)
    .first<{ count: number }>();
  if (!row || row.count > maximum) {
    c.header(
      "Retry-After",
      String(Math.ceil(((bucket + 1) * windowMs - now()) / 1000)),
    );
    throw new AppError(429, "RATE_LIMIT", "操作太频繁，请稍后再试");
  }
}
export const source = (c: Ctx) =>
  c.req.header("CF-Connecting-IP") ||
  (c.env.MODE === "local" ? "local" : "unknown");
export async function captcha(c: Ctx, token: unknown) {
  const host = new URL(c.req.url).hostname;
  if (c.env.MODE === "local" && ["localhost", "127.0.0.1"].includes(host))
    return;
  if (!c.env.TURNSTILE_SECRET)
    throw new AppError(
      503,
      "CONFIG_REQUIRED",
      "防刷验证尚未配置，暂时无法提交",
    );
  if (typeof token !== "string" || !token || token.length > 2048)
    throw new AppError(400, "CAPTCHA_REQUIRED", "请先完成人机验证");
  let result: { success?: boolean; hostname?: string; action?: string };
  try {
    const r = await fetch(
      "https://challenges.cloudflare.com/turnstile/v0/siteverify",
      {
        method: "POST",
        body: new URLSearchParams({
          secret: c.env.TURNSTILE_SECRET,
          response: token,
          remoteip: source(c),
        }),
        signal: AbortSignal.timeout(8000),
      },
    );
    if (!r.ok) throw 0;
    result = await r.json();
  } catch {
    throw new AppError(
      503,
      "CAPTCHA_UNAVAILABLE",
      "验证服务暂时不可用，请重试",
    );
  }
  if (
    !result.success ||
    result.hostname !== c.env.TURNSTILE_HOSTNAME ||
    result.action !== "forum-write"
  )
    throw new AppError(400, "CAPTCHA_FAILED", "验证未通过，请重新验证");
}
export async function cleanup(env: Bindings) {
  const cutoff = now() - 30 * 86400000;
  // Bound each cleanup invocation; repeated daily until backlog is cleared.
  await env.DB.batch([
    env.DB.prepare(
      "UPDATE posts SET title='[已删除]',body='' WHERE id IN (SELECT id FROM posts WHERE status='deleted' AND deleted_at<? AND body<>'' LIMIT 200)",
    ).bind(cutoff),
    env.DB.prepare(
      "UPDATE comments SET body='' WHERE id IN (SELECT id FROM comments WHERE status='deleted' AND deleted_at<? AND body<>'' LIMIT 200)",
    ).bind(cutoff),
    ...["rate_limits", "sessions", "auth_flows"].map((t) =>
      env.DB.prepare(
        `DELETE FROM ${t} WHERE rowid IN (SELECT rowid FROM ${t} WHERE expires_at<? LIMIT 500)`,
      ).bind(now()),
    ),
  ]);
}
