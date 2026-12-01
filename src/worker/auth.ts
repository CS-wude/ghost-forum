import { Hono } from "hono";
import type { AppEnv, Ctx } from "./env";
import type { User } from "../shared/types";
import { AppError } from "../shared/validation";
import { body, challenge, hash, now, randomToken, uid } from "./db";
import { limit, source } from "./abuse";
export async function getUser(c: Ctx): Promise<User | null> {
  const auth = c.req.header("Authorization");
  if (!auth) return null;
  if (!/^Bearer [a-zA-Z0-9_-]{1,128}$/.test(auth)) return null;
  return c.env.DB.prepare(
    "SELECT u.* FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at>? AND u.banned=0",
  )
    .bind(await hash(auth.slice(7)), now())
    .first<User>();
}
export async function requireUser(c: Ctx): Promise<User> {
  const user = await getUser(c);
  if (!user)
    throw new AppError(
      401,
      "LOGIN_REQUIRED",
      "请先登录，或重新登录已过期的会话",
    );
  return user;
}
export async function requireAdmin(c: Ctx): Promise<User> {
  const user = await requireUser(c);
  if (user.role !== "admin")
    throw new AppError(403, "FORBIDDEN", "只有管理员可以操作");
  return user;
}
export const authRoutes = new Hono<AppEnv>();
authRoutes.get("/github/start", async (c) => {
  await limit(c, "auth", source(c), 10, 60000);
  if (!c.env.GITHUB_CLIENT_ID || !c.env.GITHUB_CLIENT_SECRET)
    throw new AppError(503, "CONFIG_REQUIRED", "GitHub 登录尚未配置");
  const ch = c.req.query("challenge");
  if (!ch || !/^[A-Za-z0-9_-]{43}$/.test(ch))
    throw new AppError(400, "INVALID_INPUT", "登录校验参数无效");
  const state = randomToken();
  await c.env.DB.prepare(
    "INSERT INTO auth_flows(state_hash,challenge,expires_at) VALUES (?,?,?)",
  )
    .bind(await hash(state), ch, now() + 10 * 60000)
    .run();
  const url = new URL("https://github.com/login/oauth/authorize");
  url.search = new URLSearchParams({
    client_id: c.env.GITHUB_CLIENT_ID,
    redirect_uri: new URL("/auth/github/callback", c.req.url).href,
    state,
    code_challenge: ch,
    code_challenge_method: "S256",
    // No scope grants only public information; private profile access is unnecessary.
    scope: "",
  }).toString();
  return c.redirect(url.href, 302);
});
authRoutes.get("/github/callback", async (c) => {
  const state = c.req.query("state"),
    code = c.req.query("code");
  if (!state || !/^[a-f0-9]{64}$/.test(state) || !code || code.length > 512)
    throw new AppError(400, "OAUTH_FAILED", "GitHub 登录未完成，请重新登录");
  const ticket = randomToken();
  const row = await c.env.DB.prepare(
    "UPDATE auth_flows SET ticket_hash=?,github_code=? WHERE state_hash=? AND ticket_hash IS NULL AND expires_at>? RETURNING state_hash",
  )
    .bind(await hash(ticket), code, await hash(state), now())
    .first();
  if (!row)
    throw new AppError(400, "OAUTH_FAILED", "登录链接无效或已过期，请重新登录");
  const site = new URL(c.env.SITE_URL);
  site.hash = "/auth?ticket=" + ticket;
  return c.redirect(site.href, 302);
});
authRoutes.post("/exchange", async (c) => {
  await limit(c, "exchange", source(c), 10, 60000);
  const data = await body(c),
    ticket = data.ticket,
    verifier = data.verifier;
  if (
    typeof ticket !== "string" ||
    !/^[a-f0-9]{64}$/.test(ticket) ||
    typeof verifier !== "string" ||
    !/^[A-Za-z0-9._~-]{43,128}$/.test(verifier)
  )
    throw new AppError(400, "OAUTH_FAILED", "登录校验失败，请重新登录");
  const flow = await c.env.DB.prepare(
    "DELETE FROM auth_flows WHERE ticket_hash=? AND challenge=? AND expires_at>? RETURNING github_code",
  )
    .bind(await hash(ticket), await challenge(verifier), now())
    .first<{ github_code: string }>();
  if (!flow) throw new AppError(400, "OAUTH_FAILED", "登录链接无效或已使用");
  if (!c.env.GITHUB_CLIENT_ID || !c.env.GITHUB_CLIENT_SECRET)
    throw new AppError(503, "CONFIG_REQUIRED", "GitHub 登录尚未配置");
  let profile: { id: number; login: string; avatar_url?: string };
  try {
    const r = await fetch("https://github.com/login/oauth/access_token", {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        client_id: c.env.GITHUB_CLIENT_ID,
        client_secret: c.env.GITHUB_CLIENT_SECRET,
        code: flow.github_code,
        code_verifier: verifier,
        redirect_uri: new URL("/auth/github/callback", c.req.url).href,
      }),
      signal: AbortSignal.timeout(10000),
    });
    const credentials = (await r.json()) as { access_token?: string };
    if (!r.ok || !credentials.access_token) throw 0;
    const u = await fetch("https://api.github.com/user", {
      headers: {
        Authorization: "Bearer " + credentials.access_token,
        "User-Agent": "GhostForum",
        Accept: "application/vnd.github+json",
      },
      signal: AbortSignal.timeout(10000),
    });
    profile = await u.json();
    if (
      !u.ok ||
      !Number.isSafeInteger(profile.id) ||
      typeof profile.login !== "string"
    )
      throw 0;
  } catch {
    throw new AppError(
      502,
      "OAUTH_UNAVAILABLE",
      "GitHub 登录暂时失败，请重新尝试",
    );
  }
  const githubId = String(profile.id);
  const role = githubId === c.env.ADMIN_GITHUB_ID ? "admin" : "user";
  const avatar =
    typeof profile.avatar_url === "string" &&
    profile.avatar_url.startsWith("https://avatars.githubusercontent.com/")
      ? profile.avatar_url
      : "";
  await c.env.DB.prepare(
    "INSERT INTO users(id,github_id,nickname,avatar_url,role,created_at) VALUES (?,?,?,?,?,?) ON CONFLICT(github_id) DO UPDATE SET avatar_url=excluded.avatar_url",
  )
    .bind(uid(), githubId, profile.login.slice(0, 80), avatar, role, now())
    .run();
  // Bootstrap administrator remains authoritative even if the account existed before setup.
  if (role === "admin")
    await c.env.DB.prepare("UPDATE users SET role='admin' WHERE github_id=?")
      .bind(githubId)
      .run();
  const user = await c.env.DB.prepare("SELECT * FROM users WHERE github_id=?")
    .bind(githubId)
    .first<User>();
  if (!user || user.banned) throw new AppError(403, "BANNED", "此账号已被停用");
  const token = randomToken();
  await c.env.DB.prepare("INSERT INTO sessions VALUES (?,?,?)")
    .bind(await hash(token), user.id, now() + 86400000)
    .run();
  return c.json({ token, user });
});
authRoutes.post("/logout", async (c) => {
  await requireUser(c);
  await c.env.DB.prepare("DELETE FROM sessions WHERE token_hash=?")
    .bind(await hash(c.req.header("Authorization")!.slice(7)))
    .run();
  return c.json({ ok: true });
});
