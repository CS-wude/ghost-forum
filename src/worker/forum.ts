import { Hono } from "hono";
import type { AppEnv, Ctx } from "./env";
import { AppError, id, text } from "../shared/validation";
import { body, cursor, page, now, uid } from "./db";
import { requireUser, getUser } from "./auth";
import { captcha, limit, source } from "./abuse";
import type { Post, Comment } from "../shared/types";
export const forumRoutes = new Hono<AppEnv>();
export async function visiblePost(c: Ctx, postId: string) {
  const p = await c.env.DB.prepare(
    "SELECT * FROM posts WHERE id=? AND status='published'",
  )
    .bind(id(postId))
    .first<any>();
  if (!p) throw new AppError(404, "NOT_FOUND", "帖子不存在或已被隐藏");
  return p;
}
const postSelect = `SELECT p.*,u.nickname,u.avatar_url,c.name AS category_name,
(SELECT COUNT(*) FROM post_likes l WHERE l.post_id=p.id) AS like_count,
(SELECT COUNT(*) FROM comments cm WHERE cm.post_id=p.id AND cm.status='published') AS comment_count,
EXISTS(SELECT 1 FROM post_likes l WHERE l.post_id=p.id AND l.user_id=?) AS liked
FROM posts p JOIN users u ON p.author_id=u.id JOIN categories c ON c.id=p.category_id`;
async function listPosts(c: Ctx, author?: string) {
  const category = c.req.query("category") || "",
    q = c.req.query("q") || "";
  if (category) id(category);
  if (author) id(author);
  if (q) {
    text(q, 80, "搜索词");
    if ([...q].length < 2)
      throw new AppError(400, "INVALID_INPUT", "搜索词至少 2 个字符");
    await limit(c, "search", source(c), 10, 60000);
  }
  const scope = JSON.stringify({ category, q, author: author || "" }),
    next = cursor(c, scope);
  const params: (string | number)[] = [(await getUser(c))?.id || ""];
  let where = " WHERE p.status='published'";
  if (category) {
    where += " AND p.category_id=?";
    params.push(category);
  }
  if (author) {
    where += " AND p.author_id=?";
    params.push(author);
  }
  if (q) {
    where += " AND (p.title LIKE ? ESCAPE '\\' OR p.body LIKE ? ESCAPE '\\')";
    const pattern = "%" + q.replace(/[\\%_]/g, "\\$&") + "%";
    params.push(pattern, pattern);
  }
  if (next) {
    where += " AND (p.created_at<? OR (p.created_at=? AND p.id<?))";
    params.push(next[0], next[0], next[1]);
  }
  const rows = await c.env.DB.prepare(
    postSelect + where + " ORDER BY p.created_at DESC,p.id DESC LIMIT 21",
  )
    .bind(...params)
    .all<Post>();
  return c.json(page(rows.results, scope));
}
forumRoutes.get("/categories", async (c) =>
  c.json(
    (
      await c.env.DB.prepare(
        "SELECT id,slug,name FROM categories ORDER BY position",
      ).all()
    ).results,
  ),
);
forumRoutes.get("/posts", (c) => listPosts(c));
forumRoutes.get("/users/:id/posts", (c) => listPosts(c, c.req.param("id")));
forumRoutes.get("/posts/:id", async (c) => {
  await visiblePost(c, c.req.param("id"));
  const user = await getUser(c);
  return c.json(
    await c.env.DB.prepare(
      postSelect + " WHERE p.id=? AND p.status='published'",
    )
      .bind(user?.id || "", c.req.param("id"))
      .first(),
  );
});
forumRoutes.post("/posts", async (c) => {
  const user = await requireUser(c),
    data = await body(c);
  const title = text(data.title, 80, "标题"),
    content = text(data.body, 3000, "正文"),
    category = id(data.category_id);
  if (
    !(await c.env.DB.prepare("SELECT id FROM categories WHERE id=?")
      .bind(category)
      .first())
  )
    throw new AppError(400, "INVALID_INPUT", "分类不存在");
  await captcha(c, data.captcha);
  await limit(c, "create-post", user.id, 5, 3600000);
  const postId = uid(),
    time = now();
  await c.env.DB.prepare(
    "INSERT INTO posts(id,author_id,category_id,title,body,created_at,updated_at) VALUES (?,?,?,?,?,?,?)",
  )
    .bind(postId, user.id, category, title, content, time, time)
    .run();
  return c.json({ id: postId }, 201);
});
forumRoutes.patch("/posts/:id", async (c) => {
  const user = await requireUser(c),
    p = await visiblePost(c, c.req.param("id"));
  if (p.author_id !== user.id)
    throw new AppError(403, "FORBIDDEN", "只能编辑自己的帖子");
  const data = await body(c),
    title = text(data.title, 80, "标题"),
    content = text(data.body, 3000, "正文"),
    category = id(data.category_id);
  if (
    !(await c.env.DB.prepare("SELECT id FROM categories WHERE id=?")
      .bind(category)
      .first())
  )
    throw new AppError(400, "INVALID_INPUT", "分类不存在");
  await captcha(c, data.captcha);
  await limit(c, "edit", user.id, 30, 3600000);
  const result = await c.env.DB.prepare(
    "UPDATE posts SET title=?,body=?,category_id=?,updated_at=? WHERE id=? AND author_id=? AND status='published'",
  )
    .bind(title, content, category, now(), p.id, user.id)
    .run();
  if (!result.meta.changes)
    throw new AppError(409, "CONFLICT", "帖子状态已改变，请重新加载");
  return c.json({ ok: true });
});
forumRoutes.delete("/posts/:id", async (c) => {
  const user = await requireUser(c),
    p = await visiblePost(c, c.req.param("id"));
  if (p.author_id !== user.id)
    throw new AppError(403, "FORBIDDEN", "只能删除自己的帖子");
  await limit(c, "delete", user.id, 30, 3600000);
  await c.env.DB.prepare(
    "UPDATE posts SET status='deleted',deleted_at=?,updated_at=? WHERE id=? AND author_id=?",
  )
    .bind(now(), now(), p.id, user.id)
    .run();
  return c.json({ ok: true });
});
forumRoutes.get("/posts/:id/comments", async (c) => {
  const p = await visiblePost(c, c.req.param("id")),
    scope = "comments:" + p.id,
    next = cursor(c, scope);
  const params: (string | number)[] = [p.id];
  let where =
    " WHERE cm.post_id=? AND cm.status='published' AND EXISTS (SELECT 1 FROM posts WHERE id=cm.post_id AND status='published')";
  if (next) {
    where += " AND (cm.created_at<? OR (cm.created_at=? AND cm.id<?))";
    params.push(next[0], next[0], next[1]);
  }
  const rows = await c.env.DB.prepare(
    "SELECT cm.*,u.nickname,u.avatar_url FROM comments cm JOIN users u ON u.id=cm.author_id" +
      where +
      " ORDER BY cm.created_at DESC,cm.id DESC LIMIT 21",
  )
    .bind(...params)
    .all<Comment>();
  return c.json(page(rows.results, scope));
});
forumRoutes.post("/posts/:id/comments", async (c) => {
  const user = await requireUser(c),
    p = await visiblePost(c, c.req.param("id")),
    data = await body(c),
    content = text(data.body, 1000, "评论");
  await captcha(c, data.captcha);
  await limit(c, "comment", user.id, 30, 3600000);
  const commentId = uid(),
    time = now();
  const r = await c.env.DB.prepare(
    "INSERT INTO comments(id,post_id,author_id,body,created_at,updated_at) SELECT ?,?,?,?,?,? WHERE EXISTS (SELECT 1 FROM posts WHERE id=? AND status='published')",
  )
    .bind(commentId, p.id, user.id, content, time, time, p.id)
    .run();
  if (!r.meta.changes) throw new AppError(409, "CONFLICT", "帖子状态已改变");
  return c.json({ id: commentId }, 201);
});
async function ownedComment(c: Ctx) {
  const user = await requireUser(c);
  const cm = await c.env.DB.prepare(
    "SELECT * FROM comments WHERE id=? AND status='published'",
  )
    .bind(id(c.req.param("id")))
    .first<any>();
  if (!cm) throw new AppError(404, "NOT_FOUND", "评论不存在");
  await visiblePost(c, cm.post_id);
  if (cm.author_id !== user.id)
    throw new AppError(403, "FORBIDDEN", "只能修改自己的评论");
  return { user, cm };
}
forumRoutes.patch("/comments/:id", async (c) => {
  const { user, cm } = await ownedComment(c),
    data = await body(c),
    content = text(data.body, 1000, "评论");
  await captcha(c, data.captcha);
  await limit(c, "edit", user.id, 30, 3600000);
  const r = await c.env.DB.prepare(
    "UPDATE comments SET body=?,updated_at=? WHERE id=? AND status='published' AND EXISTS (SELECT 1 FROM posts WHERE id=comments.post_id AND status='published')",
  )
    .bind(content, now(), cm.id)
    .run();
  if (!r.meta.changes) throw new AppError(409, "CONFLICT", "评论状态已改变");
  return c.json({ ok: true });
});
forumRoutes.delete("/comments/:id", async (c) => {
  const { user, cm } = await ownedComment(c);
  await limit(c, "delete", user.id, 30, 3600000);
  await c.env.DB.prepare(
    "UPDATE comments SET status='deleted',deleted_at=?,updated_at=? WHERE id=?",
  )
    .bind(now(), now(), cm.id)
    .run();
  return c.json({ ok: true });
});
forumRoutes.on(["PUT", "DELETE"], "/posts/:id/like", async (c) => {
  const user = await requireUser(c),
    p = await visiblePost(c, c.req.param("id"));
  await limit(c, "like", user.id, 120, 60000);
  if (c.req.method === "PUT") {
    // The conditional UPSERT distinguishes an existing like from an unavailable
    // thread in the same atomic statement, including concurrent moderation.
    const row = await c.env.DB.prepare(
      "INSERT INTO post_likes SELECT ?,? WHERE EXISTS(SELECT 1 FROM posts WHERE id=? AND status='published') ON CONFLICT(user_id,post_id) DO UPDATE SET user_id=excluded.user_id RETURNING post_id",
    )
      .bind(user.id, p.id, p.id)
      .first();
    if (!row) throw new AppError(409, "CONFLICT", "帖子状态已改变，无法点赞");
  } else {
    await c.env.DB.prepare(
      "DELETE FROM post_likes WHERE user_id=? AND post_id=?",
    )
      .bind(user.id, p.id)
      .run();
  }
  return c.json({ ok: true });
});
