<script setup lang="ts">
import { ref, onMounted } from "vue";
import { request, currentUser } from "../api";
import type { Report, Page } from "../../shared/types";
const reports = ref<Report[]>([]),
  error = ref(""),
  notice = ref(""),
  target = ref(""),
  kind = ref("posts"),
  action = ref("hidden"),
  busy = ref(false),
  cursor = ref<string | null>(null);
async function load(more = false) {
  try {
    const page = await request<Page<Report>>(
      "/admin/reports" +
        (more && cursor.value
          ? "?cursor=" + encodeURIComponent(cursor.value)
          : ""),
    );
    reports.value = more ? [...reports.value, ...page.items] : page.items;
    cursor.value = page.nextCursor;
  } catch (e) {
    error.value = (e as Error).message;
  }
}
onMounted(() => {
  if (currentUser.value?.role === "admin") void load();
});
async function resolve(id: string) {
  try {
    await request("/admin/reports/" + id, "PATCH", { status: "resolved" });
    await load();
    notice.value = "举报已处理";
  } catch (e) {
    error.value = (e as Error).message;
  }
}
async function moderate() {
  busy.value = true;
  error.value = "";
  notice.value = "";
  try {
    await request(
      "/admin/" + kind.value + "/" + target.value.trim(),
      "PATCH",
      kind.value === "users"
        ? { banned: action.value === "hidden" }
        : { status: action.value },
    );
    notice.value = "管理操作已生效";
  } catch (e) {
    error.value = (e as Error).message;
  } finally {
    busy.value = false;
  }
}
</script>
<template>
  <div class="page-wrap narrow">
    <div class="eyebrow">KEEP THE SIGNAL CLEAR</div>
    <h1>彼岸管理室</h1>
    <p v-if="currentUser?.role !== 'admin'" class="notice">
      请使用管理员身份登录后访问。
    </p>
    <template v-else
      ><p class="page-description">
        内容隐藏、账号封禁与举报处理均由服务端验证权限，并记录操作日志。
      </p>
      <p v-if="error" class="error" role="alert">{{ error }}</p>
      <p v-if="notice" class="success" role="status">{{ notice }}</p>
      <section class="admin-panel">
        <h2>内容与账号管理</h2>
        <form class="compose-form" @submit.prevent="moderate">
          <label
            >对象类型<select v-model="kind">
              <option value="posts">帖子</option>
              <option value="comments">评论</option>
              <option value="users">用户</option>
            </select></label
          ><label
            >对象 ID<input
              v-model="target"
              required
              placeholder="填写帖子、评论或用户 ID" /></label
          ><label
            >操作<select v-model="action">
              <option value="hidden">
                {{ kind === "users" ? "封禁账号" : "隐藏内容" }}
              </option>
              <option value="published">
                {{ kind === "users" ? "解除封禁" : "恢复内容" }}
              </option>
            </select></label
          ><button class="button" :disabled="busy">执行操作</button>
        </form>
      </section>
      <div class="section-heading">
        <h2>待处理举报</h2>
        <button class="text-button" @click="load()">刷新</button>
      </div>
      <article v-for="r in reports" :key="r.id" class="report-card">
        <span class="category-tag">{{
          r.target_type === "post" ? "帖子" : "评论"
        }}</span>
        <p>{{ r.reason }}</p>
        <dl>
          <dt>对象 ID</dt>
          <dd>{{ r.target_id }}</dd>
          <dt>举报者 ID</dt>
          <dd>{{ r.reporter_id }}</dd>
        </dl>
        <div class="admin-actions">
          <button
            class="text-button"
            @click="
              target = r.target_id;
              kind = r.target_type === 'post' ? 'posts' : 'comments';
            "
          >
            选中管理</button
          ><RouterLink
            v-if="r.target_type === 'post'"
            :to="'/post/' + r.target_id"
            >查看帖子 ↗</RouterLink
          ><button class="text-button" @click="resolve(r.id)">
            标记已处理
          </button>
        </div>
      </article>
      <p v-if="!reports.length" class="empty-state">没有待处理举报。</p>
      <button v-if="cursor" class="button" @click="load(true)">
        更多举报
      </button></template
    >
  </div>
</template>
