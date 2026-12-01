<script setup lang="ts">
import { onMounted, ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import { exchange, login } from "../api";
const route = useRoute(),
  router = useRouter(),
  error = ref("");
onMounted(async () => {
  const ticket = String(route.query.ticket || "");
  await router.replace("/auth");
  try {
    await exchange(ticket);
    await router.replace("/");
  } catch (e) {
    error.value = (e as Error).message;
  }
});
</script>
<template>
  <div class="page-wrap narrow">
    <h1>正在连接彼岸…</h1>
    <p v-if="error" role="alert" class="error">{{ error }}</p>
    <button v-if="error" class="button primary" @click="login">
      重新登录 ↗
    </button>
    <p v-else>正在完成 GitHub 登录，请稍候。</p>
  </div>
</template>
