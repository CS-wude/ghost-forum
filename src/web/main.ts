import { createApp } from "vue";
import { createRouter, createWebHashHistory } from "vue-router";
import App from "./App.vue";
import Home from "./pages/Home.vue";
import Translator from "./pages/Translator.vue";
import PostPage from "./pages/PostPage.vue";
import Editor from "./pages/Editor.vue";
import Profile from "./pages/Profile.vue";
import Admin from "./pages/Admin.vue";
import Rules from "./pages/Rules.vue";
import Auth from "./pages/Auth.vue";
import "./styles.css";
const router = createRouter({
  history: createWebHashHistory(),
  scrollBehavior: () => ({ top: 0 }),
  routes: [
    { path: "/", component: Home },
    { path: "/translator", component: Translator },
    { path: "/post/:id", component: PostPage },
    { path: "/write", component: Editor },
    { path: "/edit/:id", component: Editor },
    { path: "/profile/:id", component: Profile },
    { path: "/admin", component: Admin },
    { path: "/rules", component: Rules },
    { path: "/auth", component: Auth },
    { path: "/:pathMatch(.*)*", component: Rules, props: { missing: true } },
  ],
});
createApp(App).use(router).mount("#app");
