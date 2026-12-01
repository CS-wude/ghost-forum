import { AppError } from "../shared/validation";
import type { Ctx } from "./env";
export const now = () => Date.now();
export const uid = () => crypto.randomUUID();
export async function hash(value: string): Promise<string> {
  return Array.from(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)),
    ),
    (x) => x.toString(16).padStart(2, "0"),
  ).join("");
}
export async function challenge(value: string): Promise<string> {
  return btoa(
    String.fromCharCode(
      ...new Uint8Array(
        await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)),
      ),
    ),
  )
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");
}
export const randomToken = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(32)), (x) =>
    x.toString(16).padStart(2, "0"),
  ).join("");
export async function body(c: Ctx): Promise<Record<string, unknown>> {
  try {
    const data = await c.req.json();
    if (!data || typeof data !== "object" || Array.isArray(data)) throw 0;
    return data;
  } catch {
    throw new AppError(400, "INVALID_JSON", "请求格式无效");
  }
}
export function cursor(c: Ctx, scope: string): [number, string] | null {
  const value = c.req.query("cursor");
  if (!value) return null;
  try {
    const parsed = JSON.parse(atob(value));
    if (
      parsed.scope !== scope ||
      !Number.isSafeInteger(parsed.at) ||
      typeof parsed.id !== "string" ||
      !/^[\w-]{1,80}$/.test(parsed.id)
    )
      throw 0;
    return [parsed.at, parsed.id];
  } catch {
    throw new AppError(400, "INVALID_CURSOR", "分页标记无效，请重新加载");
  }
}
export function page<T extends { id: string; created_at: number }>(
  rows: T[],
  scope: string,
) {
  const items = rows.slice(0, 20);
  const last = items.at(-1);
  return {
    items,
    nextCursor:
      rows.length > 20 && last
        ? btoa(JSON.stringify({ scope, at: last.created_at, id: last.id }))
        : null,
  };
}
