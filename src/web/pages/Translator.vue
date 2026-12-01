<script setup lang="ts">
import { ref, computed } from "vue";
import { useRouter } from "vue-router";
import { encodeGhost, decodeGhost } from "../../shared/codec";
const input = ref(""),
  output = ref(""),
  error = ref(""),
  notice = ref(""),
  legacy = ref(false);
const router = useRouter();
const count = computed(() => [...input.value].length);
function translate(decode = false) {
  error.value = "";
  notice.value = "";
  try {
    output.value = decode
      ? decodeGhost(input.value, legacy.value ? "legacy-js" : "ghost-v1")
      : encodeGhost(input.value);
  } catch (e) {
    output.value = "";
    error.value = (e as Error).message;
  }
}
async function copy() {
  try {
    await navigator.clipboard.writeText(output.value);
    notice.value = "已复制到剪贴板";
  } catch {
    error.value = "无法访问剪贴板，请选中结果手动复制";
  }
}
function write() {
  try {
    const value = /^[Oo ]+$/.test(output.value)
      ? decodeGhost(output.value, legacy.value ? "legacy-js" : "ghost-v1")
      : output.value;
    sessionStorage.setItem("ghost-write-body", value);
    void router.push("/write");
  } catch (e) {
    error.value = (e as Error).message;
  }
}
</script>
<template>
  <div class="page-wrap translator-page">
    <div class="eyebrow">THE OTHER SIDE, TRANSLATED</div>
    <h1>把心事，译给彼岸。</h1>
    <p class="page-description">
      中文、英文，或一只 👻。每一句话，都有另一种模样。
    </p>
    <div class="translator-grid">
      <section class="editor-panel">
        <div class="panel-heading">
          <h2>你的声音</h2>
          <span>人话 / 鬼语</span>
        </div>
        <textarea
          v-model="input"
          aria-label="待转换内容"
          placeholder="在这里，写下你想说的话…"
          spellcheck="false"
        ></textarea>
        <div class="input-foot">
          <span>{{ count }} 个字符 · 人话最多 5000 字</span
          ><button
            class="text-button"
            @click="
              input = '';
              output = '';
              error = '';
              notice = '';
            "
          >
            清空
          </button>
        </div>
      </section>
      <section class="editor-panel result-panel">
        <div class="panel-heading">
          <h2>彼岸的回响</h2>
          <span>GHOST-V1</span>
        </div>
        <textarea
          :value="output"
          aria-label="转换结果"
          readonly
          placeholder="转换后的声音，会出现在这里。"
          spellcheck="false"
        ></textarea>
        <div class="input-foot">
          <span>{{ output ? "信号已接收" : "等待信号…" }}</span
          ><button class="text-button" :disabled="!output" @click="copy">
            复制 ↗
          </button>
        </div>
      </section>
    </div>
    <div class="translator-actions">
      <button
        class="button primary"
        aria-label="翻译成鬼语"
        @click="translate(false)"
      >
        翻译成鬼语 <span>→</span></button
      ><button class="button" aria-label="还原成人话" @click="translate(true)">
        还原成人话 <span>↩</span></button
      ><button class="text-button" :disabled="!output" @click="write">
        带入发帖 ↗
      </button>
    </div>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <p v-if="notice" class="success" role="status">{{ notice }}</p>
    <details class="translator-help">
      <summary>关于这种语言</summary>
      <p>
        鬼语用 O 和 o 记录每个 Unicode
        字符，空格分隔编码单元。转换在你的浏览器中完成，不会将输入发送给服务器；它可以被任何人还原。
      </p>
      <label
        ><input v-model="legacy" type="checkbox" /> 解码旧版 JavaScript
        鬼语（仅用于兼容旧消息的 emoji）</label
      >
      <p>直接粘贴完整编码，不要手动增加或移除中间的空格。</p>
    </details>
  </div>
</template>
