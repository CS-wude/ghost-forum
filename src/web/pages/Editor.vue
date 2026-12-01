<script setup lang="ts">
import { ref, onMounted, computed } from "vue";
import { useRoute, useRouter, onBeforeRouteLeave } from "vue-router";
import { currentUser, isDemo, login, request } from "../api";
import { text } from "../../shared/validation";
import type { Post, Category } from "../../shared/types";
import GhostText from "../components/GhostText.vue";
import ModeToggle from "../components/ModeToggle.vue";
import Captcha from "../components/Captcha.vue";
const route = useRoute(),
  router = useRouter(),
  editing = !!route.params.id,
  title = ref(""),
  body = ref(""),
  category = ref("chat"),
  categories = ref<Category[]>([]),
  error = ref(""),
  busy = ref(false),
  captcha = ref(""),
  widget = ref<InstanceType<typeof Captcha>>(),
  loaded = ref(!editing),
  published = ref(false);
const draftKey = "ghost-draft-" + (route.params.id || "new");
let initial = "";
const dirty = computed(
  () => JSON.stringify([title.value, body.value, category.value]) !== initial,
);
onMounted(async () => {
  try {
    categories.value = await request<Category[]>("/categories");
    const draft = sessionStorage.getItem(draftKey);
    if (editing) {
      const p = await request<Post>("/posts/" + route.params.id);
      title.value = p.title;
      body.value = p.body;
      category.value = p.category_id;
      loaded.value = true;
    } else {
      body.value = sessionStorage.getItem("ghost-write-body") || "";
      sessionStorage.removeItem("ghost-write-body");
    }
    initial = JSON.stringify([title.value, body.value, category.value]);
    if (draft) {
      const d = JSON.parse(draft);
      title.value = d.title;
      body.value = d.body;
      category.value = d.category;
    }
  } catch (e) {
    error.value = (e as Error).message;
  }
});
function saveDraft() {
  sessionStorage.setItem(
    draftKey,
    JSON.stringify({
      title: title.value,
      body: body.value,
      category: category.value,
    }),
  );
}
onBeforeRouteLeave(() => {
  if (!published.value && dirty.value) saveDraft();
});
async function submit() {
  error.value = "";
  saveDraft();
  busy.value = true;
  try {
    text(title.value, 80, "标题");
    text(body.value, 3000, "正文");
    if (!currentUser.value) throw new Error("请先登录再发布");
    const result = await request<{ id: string }>(
      "/posts" + (editing ? "/" + route.params.id : ""),
      editing ? "PATCH" : "POST",
      {
        title: title.value,
        body: body.value,
        category_id: category.value,
        captcha: captcha.value,
      },
    );
    published.value = true;
    sessionStorage.removeItem(draftKey);
    await router.push("/post/" + (editing ? route.params.id : result.id));
  } catch (e) {
    error.value = (e as Error).message;
  } finally {
    widget.value?.reset();
    busy.value = false;
  }
}
</script>
<template>
  <div class="page-wrap">
    <div class="eyebrow">WRITE TO THE OTHER SIDE</div>
    <h1>{{ editing ? "续写这封来信。" : "让心事，有个去处。" }}</h1>
    <p class="page-description">
      输入人话，让鬼语替你开口。{{
        isDemo
          ? "当前内容只会保存在本机演示数据中。"
          : "发布的内容将对所有访客公开。"
      }}
    </p>
    <p v-if="!currentUser" class="notice">
      发布前需要登录。<button class="text-button" @click="login">
        {{ isDemo ? "选择体验身份" : "GitHub 登录" }} ↗
      </button>
    </p>
    <div class="compose-grid">
      <form class="compose-form" @submit.prevent="submit">
        <label
          >分类<select v-model="category" :disabled="!loaded">
            <option v-for="item in categories" :key="item.id" :value="item.id">
              {{ item.name }}
            </option>
          </select></label
        ><label
          >标题<input
            v-model="title"
            aria-label="标题"
            placeholder="给这封来信起个名字"
            @input="saveDraft" /></label
        ><span class="field-count">{{ [...title].length }} / 80</span
        ><label
          >正文<textarea
            v-model="body"
            aria-label="正文"
            placeholder="那些想说又没说出口的话…"
            @input="saveDraft"
          ></textarea></label
        ><span class="field-count">{{ [...body].length }} / 3000</span
        ><Captcha ref="widget" @token="captcha = $event" />
        <p v-if="error" class="error" role="alert">{{ error }}</p>
        <button
          class="button primary"
          :disabled="busy || !loaded || !currentUser"
          :aria-label="editing ? '保存修改' : '发布来信'"
          type="submit"
        >
          {{ busy ? "寄送中…" : editing ? "保存修改" : "发布来信" }}
          <span>↗</span>
        </button>
        <p class="muted small">
          草稿保存在当前浏览器会话中。请勿发布隐私信息。
        </p>
      </form>
      <aside class="compose-preview">
        <div class="panel-heading">
          <h2>来信预览</h2>
          <ModeToggle />
        </div>
        <h3>
          <GhostText
            :text="[...title].slice(0, 80).join('') || '一封未命名来信'"
          />
        </h3>
        <GhostText
          :text="[...body].slice(0, 3000).join('') || '等待你写下第一句话。'"
        />
        <div class="preview-stamp">FROM THIS SIDE<br />TO THE OTHER SIDE ↗</div>
      </aside>
    </div>
  </div>
</template>
