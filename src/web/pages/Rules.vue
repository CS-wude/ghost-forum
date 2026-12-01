<script setup lang="ts">
defineProps<{ missing?: boolean }>();
</script>
<template>
  <div class="page-wrap narrow prose">
    <div class="eyebrow">A SMALL AGREEMENT</div>
    <h1>{{ missing ? "这封来信迷路了。" : "让每一种声音，都被善待。" }}</h1>
    <template v-if="missing"
      ><p>这个页面不存在，回到广场继续寻找同频的人吧。</p>
      <RouterLink to="/" class="button primary">返回广场</RouterLink></template
    ><template v-else
      ><p class="page-description">
        彼岸是一个用鬼语交流的小小公共空间。以下约定，也适用于人话。
      </p>
      <h2>说鬼话，也要尊重他人</h2>
      <p>
        欢迎日常、故事和善意的求助。请勿发布骚扰、仇恨、诈骗、垃圾广告或他人的个人隐私。看到有问题的内容，请使用举报功能。
      </p>
      <h2>鬼语可以被任何人读懂</h2>
      <p>
        O 和 o
        是可逆的文字编码，不是加密。帖子的原文是公开内容的组成部分，切换人话即可阅读。不要在这里存放密码、住址、联系方式或其他秘密。
      </p>
      <h2>登录与公开资料</h2>
      <p>
        登录通过 GitHub 授权完成，我们不索取你的 GitHub
        密码。系统保存用于识别账号的 GitHub 用户
        ID、公开昵称和头像，以及你发布的帖子、评论、点赞、举报与必要的会话记录，不公开邮箱。GitHub
        访问令牌不会作为论坛登录令牌返回给浏览器。
      </p>
      <h2>隐私与访问安全</h2>
      <p>
        为提供论坛访问、登录和人机验证，相关服务可能处理 IP
        等必要的请求信息。论坛使用短期访问记录限制垃圾内容与异常操作。登录状态只保留在当前页面中，刷新后需要重新登录。
      </p>
      <h2>删除与管理</h2>
      <p>
        你可以编辑或删除自己的来信和回应。删除后内容立即从公开接口移除，正文在
        30
        天后由清理任务逐批清除。必要的举报和管理日志用于处理滥用；私有备份可能保留此前的数据。如需进一步删除或申诉，请通过下方维护渠道联系管理员。
      </p>
      <h2>浏览器中的数据</h2>
      <p>
        浏览器保存阅读模式偏好，未发布的草稿暂存在当前浏览器会话，可通过浏览器网站数据设置清除。
      </p>
      <h2>服务限制与联系</h2>
      <p>
        访问繁忙时，部分功能可能暂时不可用。需要申诉或删除账号时，请通过
        <a
          href="https://github.com/CS-wude/ghost-forum/issues"
          target="_blank"
          rel="noopener noreferrer"
          >GitHub Issues</a
        >
        联系维护者。不要在公开 Issue 中提交密码或其他隐私资料。
      </p></template
    >
  </div>
</template>
