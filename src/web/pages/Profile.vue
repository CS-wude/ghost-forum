<script setup lang="ts">
import { ref, computed, watch } from "vue";
import { useRoute } from "vue-router";
import { request, currentUser } from "../api";
import type { Post, Page, User } from "../../shared/types";
import LetterCard from "../components/LetterCard.vue";
import ModeToggle from "../components/ModeToggle.vue";
const route = useRoute(),
  posts = ref<Post[]>([]),
  cursor = ref<string | null>(null),
  error = ref(""),
  nickname = ref(""),
  notice = ref(""),
  loading = ref(false);
const own = computed(() => currentUser.value?.id === route.params.id);
async function load(more = false) {
  loading.value = true;
  error.value = "";
  try {
    const p = await request<Page<Post>>(
      "/users/" +
        route.params.id +
        "/posts" +
        (more && cursor.value
          ? "?cursor=" + encodeURIComponent(cursor.value)
          : ""),
    );
    posts.value = more ? [...posts.value, ...p.items] : p.items;
    cursor.value = p.nextCursor;
    nickname.value = currentUser.value?.nickname || "";
  } catch (e) {
    error.value = (e as Error).message;
  } finally {
    loading.value = false;
  }
}
watch(
  () => route.params.id,
  () => load(),
  { immediate: true },
);
async function save() {
  try {
    currentUser.value = await request<User>("/me", "PATCH", {
      nickname: nickname.value,
    });
    notice.value = "昵称已更新";
    await load();
  } catch (e) {
    error.value = (e as Error).message;
  }
}
</script>
<template>
  <div class="page-wrap narrow">
    <div class="eyebrow">A VOICE FROM THE OTHER SIDE</div>
    <h1>
      {{ own ? currentUser?.nickname : posts[0]?.nickname || "一位鬼友" }}的信箱
    </h1>
    <p class="page-description">在文字里，留下来过的痕迹。</p>
    <form v-if="own" class="profile-edit" @submit.prevent="save">
      <label>公开昵称<input v-model="nickname" maxlength="48" /></label
      ><button class="button" type="submit">更新昵称</button>
    </form>
    <p v-if="notice" role="status" class="success">{{ notice }}</p>
    <p v-if="error" role="alert" class="error">
      {{ error }} <button class="text-button" @click="load()">重试</button>
    </p>
    <div class="section-heading">
      <h2>公开来信</h2>
      <ModeToggle />
    </div>
    <LetterCard v-for="p in posts" :key="p.id" :post="p" />
    <p v-if="!posts.length" class="empty-state">
      {{ loading ? "正在接收来信…" : "这里还没有公开来信。" }}
    </p>
    <button
      v-if="cursor"
      :disabled="loading"
      class="button"
      @click="load(true)"
    >
      更多来信
    </button>
  </div>
</template>
