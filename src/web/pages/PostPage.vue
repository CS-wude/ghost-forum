<script setup lang="ts">
import { ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { request, currentUser, login, isDemo } from "../api";
import type { Post, Comment, Page } from "../../shared/types";
import { text } from "../../shared/validation";
import { timeLabel } from "../state";
import GhostText from "../components/GhostText.vue";
import ModeToggle from "../components/ModeToggle.vue";
import Captcha from "../components/Captcha.vue";
const route = useRoute(),
  router = useRouter(),
  post = ref<Post>(),
  comments = ref<Comment[]>([]),
  cursor = ref<string | null>(null),
  error = ref(""),
  loading = ref(false),
  busy = ref(false),
  reply = ref(""),
  captcha = ref(""),
  widget = ref<InstanceType<typeof Captcha>>(),
  reportOpen = ref(false),
  reportTarget = ref<{ type: string; id: string }>(),
  reason = ref(""),
  notice = ref(""),
  editId = ref(""),
  editBody = ref("");
let generation = 0;
async function load() {
  const n = ++generation;
  loading.value = true;
  error.value = "";
  post.value = undefined;
  comments.value = [];
  try {
    const [p, c] = await Promise.all([
      request<Post>("/posts/" + route.params.id),
      request<Page<Comment>>("/posts/" + route.params.id + "/comments"),
    ]);
    if (n !== generation) return;
    post.value = p;
    comments.value = c.items;
    cursor.value = c.nextCursor;
  } catch (e) {
    if (n === generation) error.value = (e as Error).message;
  } finally {
    if (n === generation) loading.value = false;
  }
}
watch(
  () => route.params.id,
  () => {
    reply.value = "";
    notice.value = "";
    void load();
  },
  { immediate: true },
);
async function more() {
  if (!cursor.value) return;
  try {
    const page = await request<Page<Comment>>(
      "/posts/" +
        route.params.id +
        "/comments?cursor=" +
        encodeURIComponent(cursor.value),
    );
    comments.value.push(...page.items);
    cursor.value = page.nextCursor;
  } catch (e) {
    error.value = (e as Error).message;
  }
}
async function run(action: () => Promise<void>) {
  busy.value = true;
  error.value = "";
  notice.value = "";
  try {
    await action();
  } catch (e) {
    error.value = (e as Error).message;
  } finally {
    widget.value?.reset();
    busy.value = false;
  }
}
function send() {
  void run(async () => {
    text(reply.value, 1000, "评论");
    await request("/posts/" + route.params.id + "/comments", "POST", {
      body: reply.value,
      captcha: captcha.value,
    });
    reply.value = "";
    await load();
  });
}
function like() {
  void run(async () => {
    if (!currentUser.value) {
      await login();
      return;
    }
    const p = post.value!;
    await request("/posts/" + p.id + "/like", p.liked ? "DELETE" : "PUT");
    post.value = await request<Post>("/posts/" + p.id);
  });
}
function removePost() {
  if (confirm("确定删除这封来信？"))
    void run(async () => {
      await request("/posts/" + route.params.id, "DELETE");
      await router.push("/");
    });
}
function removeComment(id: string) {
  if (confirm("确定删除这条回应？"))
    void run(async () => {
      await request("/comments/" + id, "DELETE");
      await load();
    });
}
function startReport(type: string, id: string) {
  reportTarget.value = { type, id };
  reportOpen.value = true;
  reason.value = "";
}
function report() {
  void run(async () => {
    text(reason.value, 500, "举报理由");
    await request("/reports", "POST", {
      target_type: reportTarget.value!.type,
      target_id: reportTarget.value!.id,
      reason: reason.value,
      captcha: captcha.value,
    });
    reportOpen.value = false;
    notice.value = isDemo
      ? "演示举报已接收，仅模拟操作。"
      : "举报已提交，管理员会尽快处理。";
  });
}
function saveComment() {
  void run(async () => {
    text(editBody.value, 1000, "评论");
    await request("/comments/" + editId.value, "PATCH", {
      body: editBody.value,
      captcha: captcha.value,
    });
    editId.value = "";
    await load();
  });
}
</script>
<template>
  <div class="page-wrap narrow">
    <RouterLink to="/" class="back-link">← 返回广场</RouterLink>
    <p v-if="loading" class="empty-state">正在打开来信…</p>
    <p v-if="error" role="alert" class="error">
      {{ error }} <button class="text-button" @click="load">重新加载</button>
    </p>
    <template v-if="post"
      ><div class="detail-heading">
        <span class="category-tag">{{ post.category_name }}</span
        ><ModeToggle />
      </div>
      <article class="detail-letter">
        <h1><GhostText :text="post.title" /></h1>
        <div class="letter-meta">
          <RouterLink :to="'/profile/' + post.author_id" class="author"
            ><span class="avatar">{{ post.nickname.slice(0, 1) }}</span
            >{{ post.nickname }}</RouterLink
          ><time>{{ timeLabel(post.created_at) }}</time
          ><span v-if="post.updated_at !== post.created_at">· 已编辑</span>
        </div>
        <div class="detail-body"><GhostText :text="post.body" /></div>
        <div class="detail-actions">
          <button
            class="button"
            :disabled="busy"
            :aria-pressed="!!post.liked"
            @click="like"
          >
            {{ post.liked ? "♥" : "♡" }} {{ post.like_count }} 共鸣</button
          ><template v-if="currentUser?.id === post.author_id"
            ><RouterLink :to="'/edit/' + post.id" class="text-button"
              >编辑</RouterLink
            ><button class="text-button" :disabled="busy" @click="removePost">
              删除
            </button></template
          ><button
            v-if="currentUser"
            class="text-button"
            @click="startReport('post', post.id)"
          >
            举报</button
          ><span class="muted small">GHOST-V1 · 公开来信</span>
        </div>
      </article>
      <section class="comments-section">
        <div class="section-heading">
          <h2>
            彼岸的回应 <span class="muted">{{ post.comment_count }}</span>
          </h2>
          <span class="muted small">最新回应在前</span>
        </div>
        <form v-if="currentUser" class="reply-form" @submit.prevent="send">
          <label for="reply">留下你的声音</label
          ><textarea
            id="reply"
            v-model="reply"
            aria-label="评论内容"
            placeholder="告诉 TA，你收到了这封来信…"
          ></textarea>
          <div class="input-foot">
            <span>{{ [...reply].length }} / 1000</span
            ><button
              class="button primary"
              :disabled="busy"
              aria-label="发送回应"
              type="submit"
            >
              发送回应 ↗
            </button>
          </div>
        </form>
        <div v-else class="notice">
          登录后，让这封来信有回响。
          <button class="text-button" @click="login">
            {{ isDemo ? "体验身份" : "GitHub 登录" }} ↗
          </button>
        </div>
        <article
          v-for="comment in comments"
          :key="comment.id"
          class="comment-card"
        >
          <div class="letter-meta">
            <RouterLink :to="'/profile/' + comment.author_id" class="author"
              ><span class="avatar">{{ comment.nickname.slice(0, 1) }}</span
              >{{ comment.nickname }}</RouterLink
            ><time>{{ timeLabel(comment.created_at) }}</time>
          </div>
          <template v-if="editId === comment.id">
            <textarea v-model="editBody" aria-label="编辑评论"></textarea
            ><button class="text-button" :disabled="busy" @click="saveComment">
              保存回应</button
            ><button class="text-button" @click="editId = ''">
              取消
            </button></template
          >
          <p v-else><GhostText :text="comment.body" /></p>
          <div class="comment-actions">
            <template v-if="currentUser?.id === comment.author_id"
              ><button
                class="text-button"
                @click="
                  editId = comment.id;
                  editBody = comment.body;
                "
              >
                编辑</button
              ><button
                class="text-button"
                :disabled="busy"
                @click="removeComment(comment.id)"
              >
                删除
              </button></template
            ><button
              v-if="currentUser"
              class="text-button"
              @click="startReport('comment', comment.id)"
            >
              举报
            </button>
          </div>
        </article>
        <p v-if="!comments.length" class="empty-state">
          暂时还没有回应，留下第一声回响吧。
        </p>
        <button v-if="cursor" class="button" :disabled="busy" @click="more">
          更多回应 ↓
        </button>
      </section>
      <form v-if="reportOpen" class="report-panel" @submit.prevent="report">
        <h2>举报内容</h2>
        <label
          >举报理由<textarea
            v-model="reason"
            placeholder="请描述需要处理的问题"
          ></textarea></label
        ><button class="button" :disabled="busy">提交举报</button
        ><button type="button" class="text-button" @click="reportOpen = false">
          取消
        </button>
      </form>
      <Captcha v-if="currentUser" ref="widget" @token="captcha = $event" />
      <p v-if="notice" role="status" class="success">{{ notice }}</p></template
    >
  </div>
</template>
