<script setup lang="ts">
import { ref, onMounted, onBeforeUnmount } from "vue";
import { isDemo } from "../api";
const emit = defineEmits<{ token: [value: string] }>();
const root = ref<HTMLDivElement>();
const error = ref("");
let widget: string | undefined;
const key = import.meta.env.VITE_TURNSTILE_SITE_KEY;
const skip = isDemo || (import.meta.env.DEV && !key);
declare global {
  interface Window {
    turnstile?: {
      render: (node: HTMLElement, options: Record<string, unknown>) => string;
      reset: (id: string) => void;
      remove: (id: string) => void;
    };
  }
}
let stopped = false;
function render() {
  if (stopped || !root.value || !window.turnstile) return;
  widget = window.turnstile.render(root.value, {
    sitekey: key,
    action: "forum-write",
    theme: "dark",
    callback: (token: string) => emit("token", token),
    "expired-callback": () => emit("token", ""),
    "error-callback": () => {
      emit("token", "");
      error.value = "验证加载失败，请刷新页面重试";
    },
  });
}
onMounted(() => {
  if (skip) return;
  if (!key) {
    error.value = "人机验证尚未配置，暂时无法提交";
    return;
  }
  if (window.turnstile) render();
  else {
    let script = document.querySelector<HTMLScriptElement>(
      "script[data-turnstile]",
    );
    if (!script) {
      script = document.createElement("script");
      script.dataset.turnstile = "true";
      script.src =
        "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
      script.async = true;
      document.head.append(script);
    }
    script.addEventListener("load", render, { once: true });
    script.addEventListener(
      "error",
      () => (error.value = "验证服务加载失败，请刷新页面重试"),
      { once: true },
    );
  }
});
onBeforeUnmount(() => {
  stopped = true;
  if (widget) window.turnstile?.remove(widget);
});
function reset() {
  emit("token", "");
  if (widget) window.turnstile?.reset(widget);
}
defineExpose({ reset });
</script>
<template>
  <div v-if="!skip" class="captcha">
    <div ref="root"></div>
    <p v-if="error" role="alert" class="error">{{ error }}</p>
  </div>
</template>
