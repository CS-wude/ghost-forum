<script setup lang="ts">
import { ref, watch } from "vue";
import { request } from "../api";
import type { Post, Category, Page } from "../../shared/types";
import LetterCard from "../components/LetterCard.vue";
import ModeToggle from "../components/ModeToggle.vue";
const posts = ref<Post[]>([]),
  categories = ref<Category[]>([]),
  category = ref(""),
  query = ref(""),
  appliedQuery = ref(""),
  cursor = ref<string | null>(null),
  loading = ref(true),
  error = ref("");
let generation = 0;
async function load(more = false) {
  const run = ++generation;
  loading.value = true;
  error.value = "";
  try {
    const params = new URLSearchParams();
    if (category.value) params.set("category", category.value);
    if (appliedQuery.value) params.set("q", appliedQuery.value);
    if (more && cursor.value) params.set("cursor", cursor.value);
    const page = await request<Page<Post>>("/posts?" + params);
    if (run !== generation) return;
    posts.value = more ? [...posts.value, ...page.items] : page.items;
    cursor.value = page.nextCursor;
  } catch (e) {
    if (run === generation) error.value = (e as Error).message;
  } finally {
    if (run === generation) loading.value = false;
  }
}
async function init() {
  try {
    categories.value = await request<Category[]>("/categories");
  } catch (e) {
    error.value = (e as Error).message;
  }
  await load();
}
void init();
watch(category, () => load());
function search() {
  appliedQuery.value = query.value.trim();
  void load();
}
</script>
<template>
  <section class="hero">
    <div class="hero-copy">
      <div class="eyebrow">
        <span class="status-dot"></span> 一个只说鬼话的地方
        <span class="eyebrow-line"></span> EST. 2026
      </div>
      <h1>
        人间太吵，<br />来这里说<span class="accent-underline">鬼话。</span>
      </h1>
      <p>把没说出口的心事，寄往彼岸。<br />换一种语言，总会有人读懂你。</p>
      <div class="hero-actions">
        <RouterLink to="/write" class="button primary"
          >写一封来信 <span>↗</span></RouterLink
        ><RouterLink to="/translator" class="hero-secondary"
          >先学一句鬼话 <span>→</span></RouterLink
        >
      </div>
      <div class="hero-footnote">
        <span class="small-star">✳</span> 不必解释太多，同频的人自然懂。
      </div>
    </div>
    <div class="hero-art" aria-hidden="true">
      <div class="orbit orbit-one"></div>
      <div class="orbit orbit-two"></div>
      <div class="orbit-label">MESSAGE FROM THE OTHER SIDE</div>
      <span class="art-cross">✳</span
      ><svg class="ghost-illustration" viewBox="0 0 260 300" fill="none">
        <path
          d="M45 238V123C45 66 80 34 130 34C180 34 215 66 215 123V238L187 220L159 242L130 222L102 242L74 220L45 238Z"
          fill="#e7ed9b"
          stroke="#e7ed9b"
          stroke-width="6"
          stroke-linejoin="round"
        />
        <ellipse cx="101" cy="126" rx="10" ry="17" fill="#22271c" />
        <ellipse cx="157" cy="126" rx="10" ry="17" fill="#22271c" />
        <path
          d="M119 163Q130 173 141 163"
          stroke="#22271c"
          stroke-width="5"
          stroke-linecap="round"
        />
        <path
          d="M53 188Q21 178 26 148M208 184Q241 172 231 144"
          stroke="#e7ed9b"
          stroke-width="16"
          stroke-linecap="round"
        />
      </svg>
      <div class="floating-note">
        <span class="note-dot"></span><span>OoOooo O OOooo</span
        ><small>一封未读来信</small>
      </div>
      <span class="art-coordinate">↳ SIGNAL FOUND<br />FREQUENCY: 00.00</span>
    </div>
  </section>
  <div class="content-layout">
    <aside class="left-rail">
      <div class="rail-label">寻找同频 / CHANNELS</div>
      <button
        :class="['channel', { selected: category === '' }]"
        @click="category = ''"
      >
        ✳ <span>全部来信</span><span>↗</span></button
      ><button
        v-for="(item, index) in categories"
        :key="item.id"
        :class="['channel', { selected: category === item.id }]"
        @click="category = item.id"
      >
        {{ ["◒", "☾", "⌁"][index] }} <span>{{ item.name }}</span><span>↗</span>
      </button>
      <div class="rail-note">
        <span class="rail-note-icon">⌁</span>
        <h3>看不懂？很正常。</h3>
        <p>点击「人话」，就能听见鬼语背后的声音。</p>
        <RouterLink to="/translator">打开翻译器 →</RouterLink>
      </div>
    </aside>
    <section class="feed">
      <div class="section-heading">
        <div>
          <div class="eyebrow">THE LETTERBOX</div>
          <h2>来自彼岸的新消息</h2>
        </div>
        <ModeToggle />
      </div>
      <form class="search-box" @submit.prevent="search">
        <span>⌕</span
        ><input
          v-model="query"
          aria-label="搜索来信"
          placeholder="搜索心事、故事或一句暗号…"
          maxlength="80"
        /><button type="submit">搜索 ↵</button>
      </form>
      <div class="feed-sort">
        <span
          >{{ appliedQuery ? "搜索「" + appliedQuery + "」" : "最新来信" }}
          <span class="muted">↓</span></span
        ><span class="muted">文字之间，藏着另一个世界</span>
      </div>
      <p v-if="error" class="error" role="alert">
        {{ error }} <button class="text-button" @click="load()">重试</button>
      </p>
      <p v-if="loading && !posts.length" class="empty-state">
        正在接收彼岸信号…
      </p>
      <p v-else-if="!posts.length && !error" class="empty-state">
        这里还很安静。寄出第一封来信吧。
      </p>
      <LetterCard v-for="post in posts" :key="post.id" :post="post" /><button
        v-if="cursor"
        class="button more-button"
        :disabled="loading"
        @click="load(true)"
      >
        {{ loading ? "接收中…" : "更多来信 ↓" }}
      </button>
    </section>
    <aside class="right-rail">
      <div class="welcome-card">
        <div class="eyebrow">BEFORE YOU WANDER</div>
        <h3>初次来到彼岸？</h3>
        <p>这里的文字看起来有点奇怪，心事却和你一样。</p>
        <ol>
          <li>选一封来信，试着读懂它</li>
          <li>切换人话，听见真实的声音</li>
          <li>留下回应，让心事有回响</li>
        </ol>
        <RouterLink to="/rules">阅读社区约定 ↗</RouterLink>
      </div>
      <div class="quote-card">
        <span>“</span>
        <p>所谓同频，<br />是你说着鬼话，<br />我却听懂了。</p>
        <small>— 彼岸广播站</small>
        <div class="quote-wave">▁ ▃ ▆ ▂ ▅ █ ▄ ▂ ▆ ▃ ▁</div>
      </div>
      <div class="privacy-note">
        ◈ 鬼语是一种可还原的文字编码。<br />请不要发布密码或私人信息。
      </div>
    </aside>
  </div>
</template>
