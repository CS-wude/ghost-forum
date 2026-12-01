<script setup lang="ts">
import type { Post } from "../../shared/types";
import GhostText from "./GhostText.vue";
import { timeLabel } from "../state";
defineProps<{ post: Post }>();
</script>
<template>
  <article class="letter-card">
    <div class="letter-meta">
      <RouterLink :to="'/profile/' + post.author_id" class="author"
        ><span class="avatar">{{ post.nickname.slice(0, 1) }}</span
        >{{ post.nickname }}</RouterLink
      ><time>{{ timeLabel(post.created_at) }}</time
      ><span class="category-tag">{{ post.category_name }}</span>
    </div>
    <RouterLink :to="'/post/' + post.id" class="letter-link"
      ><h3><GhostText :text="post.title" compact /></h3>
      <p><GhostText :text="[...post.body].slice(0, 180).join('')" compact /></p
    ></RouterLink>
    <div class="letter-footer">
      <span>♡ {{ post.like_count }} <span class="muted">共鸣</span></span
      ><RouterLink :to="'/post/' + post.id"
        >◌ {{ post.comment_count }} <span class="muted">回应</span></RouterLink
      ><RouterLink :to="'/post/' + post.id" class="read-link"
        >打开来信 ↗</RouterLink
      >
    </div>
  </article>
</template>
