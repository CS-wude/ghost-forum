import { ref } from "vue";
import type { User } from "../shared/types";
import { demoRequest, demoUser } from "./demo";
export const API_URL = (import.meta.env.VITE_API_URL || "").replace(/\/$/, "");
export const isDemo = !API_URL;
export const currentUser = ref<User | null>(null);
let token = "";
export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}
export async function request<T>(
  path: string,
  method = "GET",
  data?: unknown,
): Promise<T> {
  if (isDemo)
    return demoRequest(path, method, data, currentUser.value) as Promise<T>;
  let response: Response;
  try {
    response = await fetch(API_URL + path, {
      method,
      headers: {
        ...(data !== undefined ? { "Content-Type": "application/json" } : {}),
        ...(token ? { Authorization: "Bearer " + token } : {}),
      },
      body: data !== undefined ? JSON.stringify(data) : undefined,
      signal: AbortSignal.timeout(15000),
    });
  } catch {
    throw new ApiError(0, "NETWORK", "连接失败，请检查网络后重试；草稿已保留");
  }
  const payload = (await response.json().catch(() => null)) as {
    error?: { code?: string; message?: string };
  } | null;
  if (!response.ok) {
    if (response.status === 401) {
      token = "";
      currentUser.value = null;
    }
    throw new ApiError(
      response.status,
      payload?.error?.code || "REQUEST_FAILED",
      payload?.error?.message || "请求失败，请稍后再试",
    );
  }
  return payload as T;
}
export async function login() {
  if (isDemo) {
    currentUser.value = { ...demoUser };
    return;
  }
  const verifier = Array.from(crypto.getRandomValues(new Uint8Array(32)), (x) =>
    x.toString(16).padStart(2, "0"),
  ).join("");
  sessionStorage.setItem("ghost-oauth-verifier", verifier);
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(verifier),
  );
  const ch = btoa(String.fromCharCode(...new Uint8Array(digest)))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");
  location.assign(API_URL + "/auth/github/start?challenge=" + ch);
}
export async function exchange(ticket: string) {
  const verifier = sessionStorage.getItem("ghost-oauth-verifier");
  if (!verifier) throw new Error("当前浏览器没有登录记录，请重新登录");
  try {
    const result = await request<{ token: string; user: User }>(
      "/auth/exchange",
      "POST",
      { ticket, verifier },
    );
    token = result.token;
    currentUser.value = result.user;
  } finally {
    sessionStorage.removeItem("ghost-oauth-verifier");
  }
}
export async function logout() {
  try {
    if (!isDemo) await request("/auth/logout", "POST", {});
  } finally {
    token = "";
    currentUser.value = null;
  }
}
export async function localLogin(identity: string) {
  if (!import.meta.env.DEV || isDemo) return;
  token = "local-" + identity;
  try {
    currentUser.value = await request<User>("/me");
  } catch (e) {
    token = "";
    throw e;
  }
}
