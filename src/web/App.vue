<script setup lang="ts">
import { ref } from "vue";
import { currentUser, isDemo, login, logout, localLogin } from "./api";
const error = ref(""),
  busy = ref(false);
const dev = import.meta.env.DEV;
async function signIn() {
  busy.value = true;
  error.value = "";
  try {
    await login();
  } catch (e) {
    error.value = (e as Error).message;
  } finally {
    busy.value = false;
  }
}
async function signOut() {
  try {
    await logout();
  } catch {
    error.value = "已退出本机；服务器会话撤销未确认，请稍后重试";
  }
}
async function devLogin(event: Event) {
  try {
    await localLogin((event.target as HTMLSelectElement).value);
  } catch (e) {
    error.value = (e as Error).message;
  }
}
</script>
<template>
  <div class="site-shell">
    <header class="site-header">
      <RouterLink to="/" class="brand" aria-label="鬼语论坛首页"
        ><span class="brand-icon">◉</span
        ><span
          >鬼语<span class="brand-sub">GHOST LETTERS</span></span
        ></RouterLink
      >
      <nav aria-label="主导航">
        <RouterLink to="/" exact-active-class="current">广场</RouterLink
        ><RouterLink to="/translator" active-class="current">翻译器</RouterLink
        ><RouterLink to="/rules" active-class="current">社区约定</RouterLink>
      </nav>
      <div class="header-user">
        <template v-if="currentUser"
          ><RouterLink :to="'/profile/' + currentUser.id" class="profile-link"
            ><span class="tiny-avatar">{{
              currentUser.nickname.slice(0, 1)
            }}</span
            >{{ currentUser.nickname }}</RouterLink
          ><RouterLink v-if="currentUser.role === 'admin'" to="/admin"
            >管理</RouterLink
          ><button class="text-button" @click="signOut">退出</button></template
        ><button v-else class="login-button" :disabled="busy" @click="signIn">
          {{ isDemo ? "体验身份" : "GitHub 登录" }} <span>↗</span>
        </button>
      </div>
    </header>
    <div v-if="isDemo" class="environment-banner">
      <span class="status-dot"></span> 演示模式 ·
      示例内容与操作仅保存在此浏览器，不会发布到公共论坛。
    </div>
    <div v-else-if="dev" class="environment-banner">
      本地开发 ·
      <label
        >测试身份
        <select @change="devLogin">
          <option value="">选择身份</option>
          <option value="alice">Alice</option>
          <option value="bob">Bob</option>
          <option value="admin">管理员</option>
        </select></label
      >
      仅本地种子数据库可用
    </div>
    <p v-if="error" class="error global-error" role="alert">
      {{ error }} <button class="text-button" @click="error = ''">关闭</button>
    </p>
    <main id="main-content"><RouterView /></main>
    <footer class="site-footer">
      <RouterLink to="/" class="footer-brand">鬼语 / GHOST LETTERS</RouterLink
      ><span>每一种声音，都有回响。</span
      ><RouterLink to="/rules">规则与隐私 ↗</RouterLink
      ><span class="footer-code">OoO · OooO · OOoo</span>
    </footer>
  </div>
</template>
