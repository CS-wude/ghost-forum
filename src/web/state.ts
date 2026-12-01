import { ref, watch } from "vue";
export const readingMode = ref<"ghost" | "human">(
  localStorage.getItem("ghost-reading") === "human" ? "human" : "ghost",
);
watch(readingMode, (v) => localStorage.setItem("ghost-reading", v));
export const timeLabel = (n: number) =>
  new Intl.DateTimeFormat("zh-CN", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(n);
