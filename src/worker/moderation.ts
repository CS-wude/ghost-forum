import { Hono } from "hono";
import type { AppEnv, Ctx } from "./env";
import { AppError, id, text } from "../shared/validation";
import { body, cursor, page, now, uid } from "./db";
import { requireUser, requireAdmin } from "./auth";
import { captcha, limit } from "./abuse";
import type { Report } from "../shared/types";
export const moderationRoutes = new Hono<AppEnv>();
function audit(c: Ctx, actor: string, action: string, target: string) {
  return c.env.DB.prepare(
    "INSERT INTO moderation_logs VALUES (?,?,?,?,?)",
  ).bind(uid(), actor, action, target, now());
}
moderationRoutes.post("/reports", async (c) => {
  const user = await requireUser(c),
    data = await body(c),
    reason = text(data.reason, 500, "举报理由"),
    target = id(data.target_id);
  if (!["post", "comment"].includes(String(data.target_type)))
    throw new AppError(400, "INVALID_INPUT", "举报类型无效");
  const table = data.target_type === "post" ? "posts" : "comments";
  const visible =
    table === "posts"
      ? "status='published'"
      : "status='published' AND EXISTS (SELECT 1 FROM posts WHERE id=comments.post_id AND status='published')";
  if (
    !(await c.env.DB.prepare(
      `SELECT id FROM ${table} WHERE id=? AND ${visible}`,
    )
      .bind(target)
      .first())
  )
    throw new AppError(404, "NOT_FOUND", "举报对象不存在");
  await captcha(c, data.captcha);
  await limit(c, "report", user.id, 10, 3600000);
  const reportId = uid();
  await c.env.DB.prepare(
    "INSERT INTO reports(id,reporter_id,target_type,target_id,reason,created_at) VALUES (?,?,?,?,?,?)",
  )
    .bind(reportId, user.id, data.target_type, target, reason, now())
    .run();
  return c.json({ id: reportId }, 201);
});
moderationRoutes.get("/admin/reports", async (c) => {
  await requireAdmin(c);
  const scope = "reports",
    next = cursor(c, scope);
  const condition = next
    ? " AND (created_at<? OR (created_at=? AND id<?))"
    : "";
  const query = c.env.DB.prepare(
    "SELECT * FROM reports WHERE status='open'" +
      condition +
      " ORDER BY created_at DESC,id DESC LIMIT 21",
  );
  const rows = await (
    next ? query.bind(next[0], next[0], next[1]) : query
  ).all<Report>();
  return c.json(page(rows.results, scope));
});
moderationRoutes.patch("/admin/reports/:id", async (c) => {
  const admin = await requireAdmin(c),
    reportId = id(c.req.param("id")),
    data = await body(c);
  if (data.status !== "resolved")
    throw new AppError(400, "INVALID_INPUT", "处理状态无效");
  if (
    !(await c.env.DB.prepare("SELECT id FROM reports WHERE id=?")
      .bind(reportId)
      .first())
  )
    throw new AppError(404, "NOT_FOUND", "举报不存在");
  await c.env.DB.batch([
    c.env.DB.prepare("UPDATE reports SET status='resolved' WHERE id=?").bind(
      reportId,
    ),
    audit(c, admin.id, "resolve-report", reportId),
  ]);
  return c.json({ ok: true });
});
for (const table of ["posts", "comments"] as const)
  moderationRoutes.patch("/admin/" + table + "/:id", async (c) => {
    const admin = await requireAdmin(c),
      target = id(c.req.param("id")),
      data = await body(c);
    if (!["hidden", "published"].includes(String(data.status)))
      throw new AppError(400, "INVALID_INPUT", "内容状态无效");
    if (
      !(await c.env.DB.prepare(
        `SELECT id FROM ${table} WHERE id=? AND status<>'deleted'`,
      )
        .bind(target)
        .first())
    )
      throw new AppError(404, "NOT_FOUND", "内容不存在或已删除");
    await c.env.DB.batch([
      c.env.DB.prepare(
        `UPDATE ${table} SET status=?,updated_at=? WHERE id=? AND status<>'deleted'`,
      ).bind(data.status, now(), target),
      audit(c, admin.id, String(data.status) + "-" + table, target),
    ]);
    return c.json({ ok: true });
  });
moderationRoutes.patch("/admin/users/:id", async (c) => {
  const admin = await requireAdmin(c),
    target = id(c.req.param("id")),
    data = await body(c);
  if (typeof data.banned !== "boolean")
    throw new AppError(400, "INVALID_INPUT", "封禁状态无效");
  const user = await c.env.DB.prepare("SELECT role FROM users WHERE id=?")
    .bind(target)
    .first<{ role: string }>();
  if (!user) throw new AppError(404, "NOT_FOUND", "用户不存在");
  if (user.role === "admin")
    throw new AppError(403, "FORBIDDEN", "管理员账号不能在此封禁");
  await c.env.DB.batch([
    c.env.DB.prepare("UPDATE users SET banned=? WHERE id=?").bind(
      data.banned ? 1 : 0,
      target,
    ),
    c.env.DB.prepare("DELETE FROM sessions WHERE user_id=?").bind(target),
    audit(c, admin.id, data.banned ? "ban-user" : "unban-user", target),
  ]);
  return c.json({ ok: true });
});
