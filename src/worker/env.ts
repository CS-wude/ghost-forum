import type { Context } from "hono";
import type { User } from "../shared/types";
export interface Bindings {
  DB: D1Database;
  MODE: string;
  SITE_URL: string;
  ALLOWED_ORIGINS: string;
  GITHUB_CLIENT_ID?: string;
  GITHUB_CLIENT_SECRET?: string;
  ADMIN_GITHUB_ID?: string;
  TURNSTILE_SECRET?: string;
  TURNSTILE_HOSTNAME: string;
}
export type AppEnv = { Bindings: Bindings; Variables: { user: User } };
export type Ctx = Context<AppEnv>;
