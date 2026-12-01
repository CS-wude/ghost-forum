export interface User {
  id: string;
  github_id: string;
  nickname: string;
  avatar_url: string;
  role: "user" | "admin";
  banned: number;
}
export interface Category {
  id: string;
  slug: string;
  name: string;
}
export interface Post {
  id: string;
  author_id: string;
  category_id: string;
  title: string;
  body: string;
  codec_version: string;
  created_at: number;
  updated_at: number;
  nickname: string;
  avatar_url: string;
  category_name: string;
  like_count: number;
  comment_count: number;
  liked?: number;
}
export interface Comment {
  id: string;
  post_id: string;
  author_id: string;
  body: string;
  codec_version: string;
  created_at: number;
  nickname: string;
  avatar_url: string;
}
export interface Page<T> {
  items: T[];
  nextCursor: string | null;
}
export interface Report {
  id: string;
  reporter_id: string;
  target_type: "post" | "comment";
  target_id: string;
  reason: string;
  status: string;
  created_at: number;
}
