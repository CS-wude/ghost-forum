import type { User, Post, Comment, Category } from "../shared/types";
export const demoUser: User = {
  id: "demo-you",
  github_id: "demo",
  nickname: "初来彼岸",
  avatar_url: "",
  role: "user",
  banned: 0,
};
export const demoCategories: Category[] = [
  { id: "chat", slug: "chat", name: "彼岸闲聊" },
  { id: "story", slug: "story", name: "夜半故事" },
  { id: "help", slug: "help", name: "鬼友互助" },
];
const time = Date.now();
const seeds: Post[] = [
  {
    id: "letter-01",
    author_id: "moon",
    category_id: "chat",
    title: "如果月亮也有心事，它会说给谁听？",
    body: "今天下班时，抬头看见一轮很低的月亮。\n突然觉得，有些话用人话说不出口，换成鬼语就轻松多了。\n你今天过得怎么样？",
    nickname: "月亮邮差",
    avatar_url: "",
    category_name: "彼岸闲聊",
    like_count: 12,
    comment_count: 0,
    codec_version: "ghost-v1",
    created_at: time - 1800000,
    updated_at: time - 1800000,
  },
  {
    id: "letter-02",
    author_id: "night",
    category_id: "story",
    title: "凌晨两点，末班地铁多停了一站",
    body: "那一站没有名字，只有一盏暖黄色的灯。\n站台上的人都戴着耳机，却没有一部手机。\n门开的时候，我听见有人轻轻说：欢迎回来。",
    nickname: "夜行记录员",
    avatar_url: "",
    category_name: "夜半故事",
    like_count: 8,
    comment_count: 0,
    codec_version: "ghost-v1",
    created_at: time - 7200000,
    updated_at: time - 7200000,
  },
  {
    id: "letter-03",
    author_id: "echo",
    category_id: "help",
    title: "第一次来，怎么把一句晚安变成鬼语？",
    body: "试了旁边的翻译器，原来中文和 👻 都能转换。\n留下一句只有同频的人才能读懂的晚安吧。",
    nickname: "回声",
    avatar_url: "",
    category_name: "鬼友互助",
    like_count: 3,
    comment_count: 0,
    codec_version: "ghost-v1",
    created_at: time - 14400000,
    updated_at: time - 14400000,
  },
];
interface Store {
  posts: Post[];
  comments: Comment[];
  likes: string[];
}
function load(): Store {
  try {
    const raw = JSON.parse(localStorage.getItem("ghost-demo-v1") || "null");
    if (
      raw &&
      Array.isArray(raw.posts) &&
      Array.isArray(raw.comments) &&
      Array.isArray(raw.likes)
    )
      return raw;
  } catch {}
  return { posts: structuredClone(seeds), comments: [], likes: [] };
}
function save(s: Store) {
  localStorage.setItem("ghost-demo-v1", JSON.stringify(s));
}
export async function demoRequest(
  path: string,
  method: string,
  data: any,
  user: User | null,
): Promise<unknown> {
  const url = new URL(path, "http://demo"),
    p = url.pathname,
    s = load();
  const fail = (message: string) => {
    throw new Error(message);
  };
  if (method !== "GET" && !user) fail("请先选择体验身份");
  if (p === "/categories") return demoCategories;
  if (p === "/me")
    return method === "PATCH" ? { ...user, nickname: data.nickname } : user;
  if (p === "/posts" && method === "POST") {
    const item: Post = {
      ...data,
      id: crypto.randomUUID(),
      author_id: user!.id,
      nickname: user!.nickname,
      avatar_url: "",
      codec_version: "ghost-v1",
      created_at: Date.now(),
      updated_at: Date.now(),
      category_name:
        demoCategories.find((c) => c.id === data.category_id)?.name || "",
      like_count: 0,
      comment_count: 0,
    };
    s.posts.unshift(item);
    save(s);
    return { id: item.id };
  }
  if (method === "GET" && (p === "/posts" || /^\/users\/.+\/posts$/.test(p))) {
    let items = s.posts;
    const category = url.searchParams.get("category"),
      q = url.searchParams.get("q");
    if (category) items = items.filter((p) => p.category_id === category);
    if (q)
      items = items.filter((p) => p.title.includes(q) || p.body.includes(q));
    if (p.startsWith("/users/"))
      items = items.filter((x) => x.author_id === p.split("/")[2]);
    return {
      items: items.map((x) => ({
        ...x,
        liked: s.likes.includes(x.id) ? 1 : 0,
      })),
      nextCursor: null,
    };
  }
  const match = p.match(/^\/posts\/([^/]+)(?:\/(comments|like))?$/);
  if (match) {
    const item = s.posts.find((x) => x.id === match[1]);
    if (!item) fail("帖子不存在");
    if (match[2] === "comments") {
      if (method === "GET")
        return {
          items: s.comments.filter((c) => c.post_id === item!.id),
          nextCursor: null,
        };
      const comment: Comment = {
        id: crypto.randomUUID(),
        post_id: item!.id,
        author_id: user!.id,
        nickname: user!.nickname,
        avatar_url: "",
        body: data.body,
        codec_version: "ghost-v1",
        created_at: Date.now(),
      };
      s.comments.unshift(comment);
      item!.comment_count++;
      save(s);
      return { id: comment.id };
    }
    if (match[2] === "like") {
      const liked = s.likes.includes(item!.id);
      if (method === "PUT" && !liked) {
        s.likes.push(item!.id);
        item!.like_count++;
      }
      if (method === "DELETE" && liked) {
        s.likes = s.likes.filter((x) => x !== item!.id);
        item!.like_count--;
      }
      save(s);
      return { ok: true };
    }
    if (method === "GET")
      return { ...item, liked: s.likes.includes(item!.id) ? 1 : 0 };
    if (item!.author_id !== user!.id) fail("只能修改自己的帖子");
    if (method === "DELETE") s.posts = s.posts.filter((x) => x.id !== item!.id);
    else Object.assign(item!, data, { updated_at: Date.now() });
    save(s);
    return { ok: true };
  }
  const cm = p.match(/^\/comments\/([^/]+)$/);
  if (cm) {
    const item = s.comments.find((x) => x.id === cm[1]);
    if (!item || item.author_id !== user!.id) fail("只能修改自己的评论");
    if (method === "DELETE") {
      s.comments = s.comments.filter((x) => x.id !== cm[1]);
      const post = s.posts.find((x) => x.id === item!.post_id);
      if (post) post.comment_count--;
    } else item!.body = data.body;
    save(s);
    return { ok: true };
  }
  if (p === "/reports") return { id: crypto.randomUUID() };
  return fail("演示模式不支持此操作");
}
