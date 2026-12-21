<script setup lang="ts">
import { computed } from 'vue'
import { useRoute, useRouter, withBase } from 'vitepress'

const route = useRoute()
const router = useRouter()

const decodedPath = computed(() => {
  try {
    return decodeURIComponent(route.path)
  } catch {
    return route.path
  }
})

function goBack() {
  if (typeof window !== 'undefined' && window.history.length > 1) {
    window.history.back()
  } else {
    router.go(withBase('/'))
  }
}
</script>

<template>
  <div class="redlink-not-found">
    <p class="code">尚未发布</p>
    <h1 class="title">该词条仍在编写中</h1>
    <div class="divider" />
    <p class="quote">
      你访问的页面 <code>{{ decodedPath }}</code> 目前还没有正式发布，或尚未从知识库同步到站点。
    </p>
    <div class="actions">
      <button type="button" class="action-btn primary" @click="goBack">
        返回上一页
      </button>
      <a class="action-btn" :href="withBase('/')">回到首页</a>
      <a
        class="action-btn"
        href="https://github.com/Yubaozhi/xjtlu-handbook-page"
        target="_blank"
        rel="noreferrer"
      >
        去 GitHub 参与编写
      </a>
    </div>
  </div>
</template>

<style scoped>
.redlink-not-found {
  padding: 64px 24px 96px;
  text-align: center;
  max-width: 560px;
  margin: 0 auto;
}

.code {
  line-height: 1.4;
  font-size: 14px;
  font-weight: 600;
  color: #ba0000;
  letter-spacing: 1px;
}

.dark .code {
  color: #ff7b72;
}

.title {
  margin-top: 12px;
  line-height: 1.3;
  font-size: 26px;
  font-weight: 700;
  color: var(--vp-c-text-1);
}

.divider {
  margin: 24px auto 18px;
  width: 64px;
  height: 1px;
  background-color: var(--vp-c-divider);
}

.quote {
  margin: 0 auto;
  font-size: 15px;
  line-height: 1.7;
  color: var(--vp-c-text-2);
}

.quote code {
  padding: 2px 6px;
  border-radius: 4px;
  background-color: var(--vp-c-bg-soft);
  color: var(--vp-c-text-1);
  font-size: 13px;
}

.actions {
  margin-top: 28px;
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 12px;
}

.action-btn {
  display: inline-block;
  border: 1px solid var(--vp-c-divider);
  border-radius: 20px;
  padding: 6px 18px;
  font-size: 14px;
  font-weight: 500;
  color: var(--vp-c-text-1);
  background-color: transparent;
  text-decoration: none;
  cursor: pointer;
  transition: border-color 0.25s, color 0.25s, background-color 0.25s;
}

.action-btn:hover {
  border-color: var(--vp-c-brand-1);
  color: var(--vp-c-brand-1);
}

.action-btn.primary {
  border-color: var(--vp-c-brand-1);
  color: var(--vp-c-brand-1);
}
</style>
