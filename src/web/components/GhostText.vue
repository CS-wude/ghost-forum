<script setup lang="ts">
import { computed } from "vue";
import { encodeGhost } from "../../shared/codec";
import { readingMode } from "../state";
const props = defineProps<{ text: string; compact?: boolean }>();
const value = computed(() =>
  readingMode.value === "human" ? props.text : encodeGhost(props.text),
);
</script>
<template>
  <span
    :class="['ghost-text', { 'is-encoded': readingMode === 'ghost', compact }]"
    >{{ value }}</span
  >
</template>
