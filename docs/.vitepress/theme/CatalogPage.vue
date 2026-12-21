<script setup lang="ts">
import { computed, ref } from 'vue'
import { withBase } from 'vitepress'
import { data, type CatalogArticle, type CatalogHeadingNode } from '../catalog.data.mts'
import CatalogOutlineNode from './CatalogOutlineNode.vue'

const query = ref('')
// 默认为空：# 层级可见，## 及以下全部折叠
const expandedKeys = ref<Set<string>>(new Set())

const normalizedQuery = computed(() => query.value.trim().toLowerCase())

function outlineMatchesQuery(nodes: CatalogHeadingNode[], q: string): boolean {
  for (const node of nodes) {
    if (node.text.toLowerCase().includes(q)) return true
    if (outlineMatchesQuery(node.children, q)) return true
  }
  return false
}

function collectExpandableNodeKeys(nodes: CatalogHeadingNode[], articleLink: string, out: string[]) {
  for (const node of nodes) {
    if (node.children.length > 0) {
      out.push(`${articleLink}#${node.slug}`)
      collectExpandableNodeKeys(node.children, articleLink, out)
    }
  }
}

const filteredGroups = computed(() => {
  const q = normalizedQuery.value
  if (!q) return data.groups

  return data.groups
    .map((group) => {
      const matchedArticles = group.articles.filter((article) => {
        if (article.title.toLowerCase().includes(q)) return true
        if (article.relPath.toLowerCase().includes(q)) return true
        return outlineMatchesQuery(article.outline, q)
      })
      if (matchedArticles.length === 0) return null
      return {
        ...group,
        articles: matchedArticles,
      }
    })
    .filter((g): g is NonNullable<typeof g> => g !== null)
})

const filteredArticleCount = computed(() =>
  filteredGroups.value.reduce((sum, g) => sum + g.articles.length, 0)
)

const allExpandableKeys = computed(() => {
  const keys: string[] = []
  for (const group of data.groups) {
    for (const article of group.articles) {
      if (!article.hasH1 && article.outline.length > 0) {
        keys.push(`article:${article.relPath}`)
      }
      collectExpandableNodeKeys(article.outline, article.link, keys)
    }
  }
  return keys
})

const isAllExpanded = computed(() => {
  const keys = allExpandableKeys.value
  if (keys.length === 0) return false
  return keys.every((k) => expandedKeys.value.has(k))
})

function isArticleOutlineVisible(article: CatalogArticle): boolean {
  if (article.outline.length === 0) return false
  if (normalizedQuery.value) return true
  if (article.hasH1) return true
  return expandedKeys.value.has(`article:${article.relPath}`)
}

function toggleKey(key: string) {
  const next = new Set(expandedKeys.value)
  if (next.has(key)) {
    next.delete(key)
  } else {
    next.add(key)
  }
  expandedKeys.value = next
}

function toggleAll() {
  if (isAllExpanded.value) {
    expandedKeys.value = new Set()
  } else {
    expandedKeys.value = new Set(allExpandableKeys.value)
  }
}
</script>

<template>
  <div class="catalog-wrapper">
    <div class="catalog-toolbar">
      <div class="catalog-stats">
        共 <strong>{{ filteredArticleCount }}</strong> 篇文章 ·
        <strong>{{ filteredGroups.length }}</strong> 个分类
      </div>
      <div class="catalog-actions">
        <input
          v-model="query"
          type="search"
          class="catalog-search"
          placeholder="搜索文章标题或大纲章节..."
          aria-label="搜索文章标题或大纲章节"
        />
        <button
          v-if="allExpandableKeys.length > 0"
          type="button"
          class="catalog-btn"
          @click="toggleAll"
        >
          {{ isAllExpanded ? '折叠到 # 层级' : '全部展开' }}
        </button>
      </div>
    </div>

    <div v-if="filteredGroups.length === 0" class="catalog-empty">
      <p v-if="normalizedQuery">没有找到与「{{ query }}」匹配的文章或章节。</p>
      <p v-else>当前还没有已收录的文章。</p>
    </div>

    <section
      v-for="group in filteredGroups"
      :key="group.key"
      class="catalog-group"
    >
      <h2 class="catalog-group-title">
        <a v-if="group.link" :href="withBase(group.link)">{{ group.name }}</a>
        <span v-else>{{ group.name }}</span>
        <span class="catalog-group-count">{{ group.articles.length }}</span>
      </h2>

      <div class="catalog-articles">
        <article
          v-for="article in group.articles"
          :key="article.relPath"
          class="catalog-card"
        >
          <div class="catalog-card-header">
            <div class="catalog-card-title-wrap">
              <a :href="withBase(article.link)" class="catalog-card-title">
                {{ article.title }}
              </a>
              <span class="catalog-card-path">{{ article.relPath }}</span>
            </div>

            <button
              v-if="!article.hasH1 && article.outline.length > 0"
              type="button"
              class="catalog-toggle"
              :aria-expanded="isArticleOutlineVisible(article)"
              :aria-label="isArticleOutlineVisible(article) ? '收起大纲' : '展开大纲'"
              @click="toggleKey(`article:${article.relPath}`)"
            >
              <span>{{ article.headingCount }} 节</span>
              <svg
                class="catalog-chevron"
                :class="{ open: isArticleOutlineVisible(article) }"
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2.2"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
              >
                <polyline points="9 6 15 12 9 18" />
              </svg>
            </button>
            <span
              v-else-if="article.headingCount > 0"
              class="catalog-heading-badge"
            >
              {{ article.headingCount }} 节
            </span>
          </div>

          <ul
            v-if="isArticleOutlineVisible(article)"
            class="catalog-outline"
          >
            <CatalogOutlineNode
              v-for="node in article.outline"
              :key="node.slug"
              :node="node"
              :article-link="article.link"
              :node-key="`${article.link}#${node.slug}`"
              :expanded-keys="expandedKeys"
              :force-expand="Boolean(normalizedQuery)"
              :query="query"
              @toggle="toggleKey"
            />
          </ul>
        </article>
      </div>
    </section>
  </div>
</template>

<style scoped>
.catalog-wrapper {
  margin-top: 1.5rem;
}

.catalog-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  margin-bottom: 1.75rem;
  padding-bottom: 1rem;
  border-bottom: 1px solid var(--vp-c-divider);
}

.catalog-stats {
  color: var(--vp-c-text-2);
  font-size: 0.92rem;
}

.catalog-stats strong {
  color: var(--vp-c-text-1);
}

.catalog-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem;
}

.catalog-search {
  width: 240px;
  max-width: 100%;
  padding: 0.42rem 0.75rem;
  border: 1px solid var(--vp-c-divider);
  border-radius: 8px;
  background-color: var(--vp-c-bg-soft);
  color: var(--vp-c-text-1);
  font-size: 0.9rem;
  transition: border-color 0.2s;
}

.catalog-search:focus {
  outline: none;
  border-color: var(--vp-c-brand-1);
}

.catalog-btn {
  padding: 0.42rem 0.85rem;
  border: 1px solid var(--vp-c-divider);
  border-radius: 8px;
  background-color: var(--vp-c-bg-soft);
  color: var(--vp-c-text-1);
  font-size: 0.86rem;
  cursor: pointer;
  transition: border-color 0.2s, color 0.2s;
}

.catalog-btn:hover {
  border-color: var(--vp-c-brand-1);
  color: var(--vp-c-brand-1);
}

.catalog-empty {
  padding: 2.5rem 1rem;
  text-align: center;
  color: var(--vp-c-text-2);
  background-color: var(--vp-c-bg-soft);
  border-radius: 12px;
}

.catalog-group {
  margin-bottom: 2.25rem;
}

.catalog-group-title {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin: 0 0 1rem;
  padding-top: 0;
  border-top: none;
  font-size: 1.25rem;
  font-weight: 600;
}

.catalog-group-title a {
  color: var(--vp-c-text-1);
  text-decoration: none;
}

.catalog-group-title a:hover {
  color: var(--vp-c-brand-1);
}

.catalog-group-count {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 1.4rem;
  height: 1.4rem;
  padding: 0 0.45rem;
  border-radius: 999px;
  background-color: var(--vp-c-bg-soft);
  color: var(--vp-c-text-2);
  font-size: 0.78rem;
  font-weight: 500;
}

.catalog-articles {
  display: grid;
  gap: 0.9rem;
}

.catalog-card {
  padding: 1rem 1.15rem;
  border: 1px solid var(--vp-c-divider);
  border-radius: 12px;
  background-color: var(--vp-c-bg-soft);
  transition: border-color 0.2s;
}

.catalog-card:hover {
  border-color: var(--vp-c-brand-2);
}

.catalog-card-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 0.75rem;
}

.catalog-card-title-wrap {
  display: flex;
  flex-direction: column;
  gap: 0.15rem;
  min-width: 0;
}

.catalog-card-title {
  color: var(--vp-c-text-1);
  font-size: 1.05rem;
  font-weight: 600;
  text-decoration: none;
  line-height: 1.4;
}

.catalog-card-title:hover {
  color: var(--vp-c-brand-1);
}

.catalog-card-path {
  color: var(--vp-c-text-3);
  font-size: 0.78rem;
  font-family: var(--vp-font-family-mono);
}

.catalog-toggle {
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
  padding: 0.2rem 0.55rem;
  border: 1px solid var(--vp-c-divider);
  border-radius: 6px;
  background-color: var(--vp-c-bg);
  color: var(--vp-c-text-2);
  font-size: 0.78rem;
  white-space: nowrap;
  cursor: pointer;
  transition: color 0.2s, border-color 0.2s;
}

.catalog-toggle:hover {
  color: var(--vp-c-brand-1);
  border-color: var(--vp-c-brand-1);
}

.catalog-heading-badge {
  color: var(--vp-c-text-3);
  font-size: 0.78rem;
  white-space: nowrap;
  padding-top: 0.15rem;
}

.catalog-chevron {
  display: block;
  transition: transform 0.18s ease;
}

.catalog-chevron.open {
  transform: rotate(90deg);
}

.catalog-outline {
  margin: 0.75rem 0 0;
  padding: 0.65rem 0 0 0;
  border-top: 1px dashed var(--vp-c-divider);
  list-style: none;
}

@media (max-width: 640px) {
  .catalog-search {
    width: 100%;
  }

  .catalog-actions {
    width: 100%;
  }
}
</style>
