import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import type { AppEnv, Bindings } from "./env";
import { AppError, text } from "../shared/validation";
import { authRoutes, requireUser } from "./auth";
import { forumRoutes } from "./forum";
import { moderationRoutes } from "./moderation";
import { body } from "./db";
import { limit, source, cleanup } from "./abuse";
const app = new Hono<AppEnv>();
app.use("*", async (c, next) => {
  c.header("Cache-Control", "no-store");
  c.header("X-Content-Type-Options", "nosniff");
  c.header("Referrer-Policy", "no-referrer");
  const origin = c.req.header("Origin");
  const allowed = c.env.ALLOWED_ORIGINS.split(",").map((x) => x.trim());
  if (origin && !allowed.includes(origin))
    throw new AppError(403, "ORIGIN_DENIED", "此来源不允许访问");
  if (origin) {
    c.header("Access-Control-Allow-Origin", origin);
    c.header("Vary", "Origin");
    c.header("Access-Control-Expose-Headers", "Retry-After");
  }
  if (c.req.method === "OPTIONS") {
    c.header(
      "Access-Control-Allow-Methods",
      "GET,POST,PATCH,PUT,DELETE,OPTIONS",
    );
    c.header("Access-Control-Allow-Headers", "Content-Type,Authorization");
    return c.body(null, 204);
  }
  if (c.req.url.length > 4096)
    throw new AppError(400, "INVALID_INPUT", "请求地址过长");
  if (
    c.req.method === "GET" &&
    !c.req.path.startsWith("/auth/") &&
    c.req.path !== "/health"
  )
    await limit(c, "read", source(c), 60, 60000);
  if (["POST", "PATCH", "PUT", "DELETE"].includes(c.req.method))
    await limit(c, "write-source", source(c), 60, 60000);
  await next();
});
app.use(
  "*",
  bodyLimit({
    maxSize: 65536,
    onError: (c) =>
      c.json({ error: { code: "TOO_LARGE", message: "提交内容过大" } }, 413),
  }),
);
app.get("/health", (c) => c.json({ ok: true, service: "ghost-forum" }));
app.route("/auth", authRoutes);
app.get("/me", async (c) => c.json(await requireUser(c)));
app.patch("/me", async (c) => {
  const user = await requireUser(c),
    data = await body(c),
    nickname = text(data.nickname, 24, "昵称");
  await limit(c, "profile", user.id, 10, 3600000);
  await c.env.DB.prepare("UPDATE users SET nickname=? WHERE id=?")
    .bind(nickname, user.id)
    .run();
  return c.json({ ...user, nickname });
});
app.route("/", forumRoutes);
app.route("/", moderationRoutes);
app.notFound((c) =>
  c.json({ error: { code: "NOT_FOUND", message: "页面或接口不存在" } }, 404),
);
app.onError((err, c) => {
  if (err instanceof AppError)
    return c.json(
      { error: { code: err.code, message: err.message } },
      err.status as 400,
    );
  // Never return SQL, OAuth codes, headers or secret values in errors/logs.
  console.error("API_UNAVAILABLE", c.req.method, c.req.path);
  return c.json(
    {
      error: {
        code: "UNAVAILABLE",
        message: "服务暂时不可用，请稍后重试；未确认成功的内容请保留草稿",
      },
    },
    503,
  );
});
export default {
  fetch: app.fetch,
  scheduled: (
    _event: ScheduledController,
    env: Bindings,
    ctx: ExecutionContext,
  ) => ctx.waitUntil(cleanup(env)),
};
export { app };
