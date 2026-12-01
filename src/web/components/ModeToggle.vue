<script setup lang="ts">
import { readingMode } from "../state";
</script>
<template>
  <div class="mode-toggle" aria-label="阅读模式">
    <button
      :class="{ active: readingMode === 'ghost' }"
      :aria-pressed="readingMode === 'ghost'"
      @click="readingMode = 'ghost'"
    >
      鬼语</button
    ><button
      :class="{ active: readingMode === 'human' }"
      :aria-pressed="readingMode === 'human'"
      @click="readingMode = 'human'"
    >
      人话
    </button>
  </div>
</template>
