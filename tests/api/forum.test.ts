import {
  beforeAll,
  afterAll,
  beforeEach,
  describe,
  it,
  expect,
  vi,
} from "vitest";
import { Miniflare, convertV4MiniflareOptions } from "miniflare";
import { readFileSync } from "node:fs";
import { app } from "../../src/worker/index";
import { hash, challenge } from "../../src/worker/db";
import type { Bindings } from "../../src/worker/env";
let mf: Miniflare, env: Bindings;
const sql = readFileSync(
  new URL("../../migrations/0001_initial.sql", import.meta.url),
  "utf8",
);
async function request(
  path: string,
  method = "GET",
  data?: unknown,
  token?: string,
) {
  return app.request(
    "http://localhost" + path,
    {
      method,
      headers: {
        Origin: "http://127.0.0.1:5173",
        ...(data ? { "Content-Type": "application/json" } : {}),
        ...(token ? { Authorization: "Bearer " + token } : {}),
      },
      body: data ? JSON.stringify(data) : undefined,
    },
    env,
  );
}
async function post(token = "alice", title = "你好鬼友") {
  const r = await request(
    "/posts",
    "POST",
    { title, body: " 你好\n👻 ", category_id: "chat" },
    token,
  );
  expect(r.status).toBe(201);
  return (await r.json()).id as string;
}
beforeAll(async () => {
  mf = new Miniflare(
    convertV4MiniflareOptions({
      modules: true,
      script: 'export default {fetch(){return new Response("ok")}}',
      compatibilityDate: "2026-12-01",
      d1Databases: ["DB"],
    }),
  );
  env = {
    DB: (await mf.getD1Database("DB")) as unknown as D1Database,
    MODE: "local",
    SITE_URL: "http://127.0.0.1:5173/",
    ALLOWED_ORIGINS: "http://127.0.0.1:5173",
    TURNSTILE_HOSTNAME: "127.0.0.1",
    GITHUB_CLIENT_ID: "test-client",
    GITHUB_CLIENT_SECRET: "test-secret",
    ADMIN_GITHUB_ID: "3",
  };
  await env.DB.batch(
    sql
      .split(";")
      .map((s) => s.trim())
      .filter(Boolean)
      .map((s) => env.DB.prepare(s)),
  );
});
afterAll(async () => {
  await mf.dispose();
});
beforeEach(async () => {
  vi.restoreAllMocks();
  for (const table of [
    "moderation_logs",
    "reports",
    "post_likes",
    "comments",
    "posts",
    "sessions",
    "auth_flows",
    "rate_limits",
    "users",
  ])
    await env.DB.prepare("DELETE FROM " + table).run();
  for (const [name, num, role] of [
    ["alice", "1", "user"],
    ["bob", "2", "user"],
    ["admin", "3", "admin"],
  ]) {
    await env.DB.prepare(
      "INSERT INTO users(id,github_id,nickname,role,created_at) VALUES (?,?,?,?,?)",
    )
      .bind(name, num, name, role, Date.now())
      .run();
    await env.DB.prepare("INSERT INTO sessions VALUES (?,?,?)")
      .bind(await hash(name), name, Date.now() + 3600000)
      .run();
  }
});
describe("persistent forum", () => {
  it("requires login and rejects wrong origins", async () => {
    expect((await request("/posts", "POST", { title: "x" })).status).toBe(401);
    const r = await app.request(
      "http://localhost/posts",
      { headers: { Origin: "https://evil.test" } },
      env,
    );
    expect(r.status).toBe(403);
  });
  it("persists unicode and comments; prevents cross-user mutation", async () => {
    const p = await post();
    const r = await request(
      "/posts/" + p + "/comments",
      "POST",
      { body: "回应 👻" },
      "bob",
    );
    expect(r.status).toBe(201);
    const comment = await r.json();
    expect(
      (
        await request(
          "/comments/" + comment.id,
          "PATCH",
          { body: "偷改" },
          "alice",
        )
      ).status,
    ).toBe(403);
    expect(
      (
        await request(
          "/posts/" + p,
          "PATCH",
          { title: "偷改", body: "x", category_id: "chat" },
          "bob",
        )
      ).status,
    ).toBe(403);
    expect((await (await request("/posts/" + p)).json()).body).toBe(
      " 你好\n👻 ",
    );
    expect(
      (await (await request("/posts/" + p + "/comments")).json()).items,
    ).toHaveLength(1);
  });
  it("likes are idempotent even with concurrent requests", async () => {
    const p = await post();
    const rs = await Promise.all([
      request("/posts/" + p + "/like", "PUT", undefined, "bob"),
      request("/posts/" + p + "/like", "PUT", undefined, "bob"),
    ]);
    expect(rs.every((r) => r.ok)).toBe(true);
    expect((await (await request("/posts/" + p)).json()).like_count).toBe(1);
  });
  it("hides content across every public entry and blocks interaction", async () => {
    const p = await post();
    expect(
      (
        await request(
          "/admin/posts/" + p,
          "PATCH",
          { status: "hidden" },
          "admin",
        )
      ).status,
    ).toBe(200);
    expect((await request("/posts/" + p)).status).toBe(404);
    for (const path of ["/posts", "/posts?q=你好", "/users/alice/posts"])
      expect((await (await request(path)).json()).items).toHaveLength(0);
    expect(
      (await request("/posts/" + p + "/comments", "POST", { body: "x" }, "bob"))
        .status,
    ).toBe(404);
    expect(
      (await request("/posts/" + p + "/like", "PUT", undefined, "bob")).status,
    ).toBe(404);
  });
  it("validates lengths, invalid IDs and SQL search literals", async () => {
    expect(
      (
        await request(
          "/posts",
          "POST",
          { title: "a".repeat(81), body: "x", category_id: "chat" },
          "alice",
        )
      ).status,
    ).toBe(400);
    await post();
    expect(
      (await (await request("/posts?q=%25%25")).json()).items,
    ).toHaveLength(0);
    expect((await request("/posts?cursor=bad")).status).toBe(400);
  });
  it("paginates deterministically with tied timestamps", async () => {
    for (let n = 0; n < 22; n++)
      await env.DB.prepare(
        "INSERT INTO posts(id,author_id,category_id,title,body,created_at,updated_at) VALUES (?,'alice','chat','页','页',123,123)",
      )
        .bind("p" + n.toString().padStart(2, "0"))
        .run();
    const a = await (await request("/posts")).json();
    expect(a.items).toHaveLength(20);
    const b = await (
      await request("/posts?cursor=" + encodeURIComponent(a.nextCursor))
    ).json();
    expect(b.items).toHaveLength(2);
    expect(new Set([...a.items, ...b.items].map((p: any) => p.id)).size).toBe(
      22,
    );
    expect(
      (
        await request(
          "/posts?category=chat&cursor=" + encodeURIComponent(a.nextCursor),
        )
      ).status,
    ).toBe(400);
  });
  it("deletes content and retains original only for retention window", async () => {
    const p = await post();
    expect(
      (await request("/posts/" + p, "DELETE", undefined, "alice")).ok,
    ).toBe(true);
    expect((await request("/posts/" + p)).status).toBe(404);
    expect(
      (
        await env.DB.prepare("SELECT deleted_at FROM posts WHERE id=?")
          .bind(p)
          .first<any>()
      ).deleted_at,
    ).toBeGreaterThan(0);
  });
});
describe("moderation and abuse", () => {
  it("rejects normal admin access and invalid report targets", async () => {
    expect(
      (await request("/admin/reports", "GET", undefined, "alice")).status,
    ).toBe(403);
    expect(
      (
        await request(
          "/reports",
          "POST",
          { target_type: "post", target_id: "missing", reason: "x" },
          "bob",
        )
      ).status,
    ).toBe(404);
  });
  it("handles reports and revokes sessions on ban", async () => {
    const p = await post();
    const r = await request(
      "/reports",
      "POST",
      { target_type: "post", target_id: p, reason: "垃圾内容" },
      "bob",
    );
    expect(r.status).toBe(201);
    const report = await r.json();
    expect(
      (
        await request(
          "/admin/reports/" + report.id,
          "PATCH",
          { status: "resolved" },
          "admin",
        )
      ).ok,
    ).toBe(true);
    expect(
      (await request("/admin/users/alice", "PATCH", { banned: true }, "admin"))
        .ok,
    ).toBe(true);
    expect((await request("/me", "GET", undefined, "alice")).status).toBe(401);
    expect(
      (
        await env.DB.prepare("SELECT * FROM sessions WHERE user_id=?")
          .bind("alice")
          .all()
      ).results,
    ).toHaveLength(0);
  });
  it("limits writes and rejects captcha in production", async () => {
    for (let i = 0; i < 5; i++) await post();
    expect(
      (
        await request(
          "/posts",
          "POST",
          { title: "多了", body: "x", category_id: "chat" },
          "alice",
        )
      ).status,
    ).toBe(429);
    env.MODE = "production";
    try {
      const r = await request(
        "/posts",
        "POST",
        { title: "x", body: "x", category_id: "chat" },
        "bob",
      );
      expect(r.status).toBe(503);
    } finally {
      env.MODE = "local";
    }
  });
  it("does not report success on DB failure", async () => {
    const broken = {
      ...env,
      DB: {
        prepare() {
          throw new Error("D1 unavailable");
        },
      },
    };
    const r = await app.request(
      "http://localhost/posts",
      {},
      broken as Bindings,
    );
    expect(r.status).toBe(503);
    expect(JSON.stringify(await r.json())).not.toContain("D1 unavailable");
  });
});
describe("authentication", () => {
  it("requests only public GitHub information without private profile scopes", async () => {
    const response = await request(
      "/auth/github/start?challenge=" + "A".repeat(43),
    );
    expect(response.status).toBe(302);
    const url = new URL(response.headers.get("location")!);
    expect(url.searchParams.get("scope")).toBe("");
  });

  it("rejects expired/revoked sessions and logs out", async () => {
    await env.DB.prepare("UPDATE sessions SET expires_at=0 WHERE user_id=?")
      .bind("alice")
      .run();
    expect((await request("/me", "GET", undefined, "alice")).status).toBe(401);
    expect((await request("/auth/logout", "POST", {}, "bob")).ok).toBe(true);
    expect((await request("/me", "GET", undefined, "bob")).status).toBe(401);
  });
  it("rejects state mismatch, verifier mismatch and ticket replay", async () => {
    const verifier = "v".repeat(64),
      ch = await challenge(verifier);
    const start = await request("/auth/github/start?challenge=" + ch);
    expect(start.status).toBe(302);
    const state = new URL(start.headers.get("location")!).searchParams.get(
      "state",
    )!;
    expect(
      (await request("/auth/github/callback?code=x&state=bad")).status,
    ).toBe(400);
    const cb = await request(
      "/auth/github/callback?code=github-code&state=" + state,
    );
    expect(cb.status).toBe(302);
    const location = cb.headers.get("location")!;
    const ticket = new URLSearchParams(location.split("?")[1]).get("ticket")!;
    expect(
      (
        await request("/auth/exchange", "POST", {
          ticket,
          verifier: "z".repeat(64),
        })
      ).status,
    ).toBe(400);
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: any) =>
        String(input).includes("access_token")
          ? new Response(JSON.stringify({ access_token: "github-private" }))
          : new Response(
              JSON.stringify({
                id: 99,
                login: "ghost",
                avatar_url: "https://avatars.githubusercontent.com/u/99",
              }),
            ),
      ),
    );
    try {
      const good = await request("/auth/exchange", "POST", {
        ticket,
        verifier,
      });
      expect(good.status).toBe(200);
      const data = await good.json();
      expect(data.token).toBeTruthy();
      expect(JSON.stringify(data)).not.toContain("github-private");
      expect(
        (await request("/auth/exchange", "POST", { ticket, verifier })).status,
      ).toBe(400);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

// Interleave moderation with an actual D1 read/write after the earlier lookup.
function interleave(
  needle: string,
  mutation: (db: D1Database) => Promise<unknown>,
): Bindings {
  const real = env.DB;
  const db = new Proxy(real, {
    get(target, key) {
      if (key === "prepare")
        return (sql: string) => {
          const statement = target.prepare(sql);
          if (!sql.includes(needle)) return statement;
          return {
            bind(...args: unknown[]) {
              const bound = statement.bind(...args);
              return {
                async all() {
                  await mutation(real);
                  return bound.all();
                },
                async run() {
                  await mutation(real);
                  return bound.run();
                },
                async first() {
                  await mutation(real);
                  return bound.first();
                },
              };
            },
          };
        };
      const value = Reflect.get(target, key);
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
  return { ...env, DB: db };
}
describe("review regressions", () => {
  it("caps rejected read counters without further writes", async () => {
    for (let n = 0; n < 60; n++)
      expect((await request("/categories")).status).toBe(200);
    const capped = await request("/categories");
    expect(capped.status).toBe(429);
    expect(capped.headers.get("Retry-After")).toBeTruthy();
    expect(
      (
        await env.DB.prepare(
          "SELECT count FROM rate_limits WHERE key LIKE 'read:%'",
        ).first<{ count: number }>()
      )?.count,
    ).toBe(60);
  });
  it("limits source writes even when no valid account is used", async () => {
    for (let n = 0; n < 60; n++)
      expect((await request("/posts", "POST", { title: "x" })).status).toBe(
        401,
      );
    expect((await request("/posts", "POST", { title: "x" })).status).toBe(429);
  });
  it("does not reveal comments if their parent is hidden during pagination", async () => {
    const p = await post();
    await request(
      "/posts/" + p + "/comments",
      "POST",
      { body: "private after hiding" },
      "bob",
    );
    const racing = interleave("FROM comments cm JOIN users", (db) =>
      db.prepare("UPDATE posts SET status='hidden' WHERE id=?").bind(p).run(),
    );
    const response = await app.request(
      "http://localhost/posts/" + p + "/comments",
      {},
      racing,
    );
    expect(JSON.stringify(await response.json())).not.toContain(
      "private after hiding",
    );
  });
  it("does not claim a like succeeded after moderation hides the thread", async () => {
    const p = await post();
    const racing = interleave("INTO post_likes", (db) =>
      db.prepare("UPDATE posts SET status='hidden' WHERE id=?").bind(p).run(),
    );
    const response = await app.request(
      "http://localhost/posts/" + p + "/like",
      { method: "PUT", headers: { Authorization: "Bearer bob" } },
      racing,
    );
    expect(response.status).toBe(409);
    expect(
      (
        await env.DB.prepare("SELECT * FROM post_likes WHERE post_id=?")
          .bind(p)
          .all()
      ).results,
    ).toHaveLength(0);
  });
});
