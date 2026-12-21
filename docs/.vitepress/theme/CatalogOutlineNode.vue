<script setup lang="ts">
import { computed } from 'vue'
import { withBase } from 'vitepress'
import type { CatalogHeadingNode } from '../catalog.data.mts'

defineOptions({ name: 'CatalogOutlineNode' })

const props = defineProps<{
  node: CatalogHeadingNode
  articleLink: string
  nodeKey: string
  expandedKeys: Set<string>
  forceExpand: boolean
  query: string
}>()

const emit = defineEmits<{
  toggle: [key: string]
}>()

const hasChildren = computed(() => props.node.children.length > 0)
const isOpen = computed(() => props.forceExpand || props.expandedKeys.has(props.nodeKey))
const isMatched = computed(() => {
  const q = props.query.trim().toLowerCase()
  return q.length > 0 && props.node.text.toLowerCase().includes(q)
})
</script>

<template>
  <li class="outline-node" :class="`level-${node.level}`">
    <div class="outline-row" :class="{ matched: isMatched }">
      <button
        v-if="hasChildren"
        type="button"
        class="outline-toggle"
        :aria-expanded="isOpen"
        :aria-label="isOpen ? '收起子章节' : '展开子章节'"
        @click="emit('toggle', nodeKey)"
      >
        <svg
          class="outline-chevron"
          :class="{ open: isOpen }"
          width="16"
          height="16"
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
      <span v-else class="outline-bullet" aria-hidden="true">·</span>

      <a
        :href="withBase(`${articleLink}#${node.slug}`)"
        class="outline-link"
      >
        {{ node.text }}
      </a>
    </div>

    <ul v-if="hasChildren && isOpen" class="outline-children">
      <CatalogOutlineNode
        v-for="child in node.children"
        :key="child.slug"
        :node="child"
        :article-link="articleLink"
        :node-key="`${articleLink}#${child.slug}`"
        :expanded-keys="expandedKeys"
        :force-expand="forceExpand"
        :query="query"
        @toggle="emit('toggle', $event)"
      />
    </ul>
  </li>
</template>

<style scoped>
.outline-node {
  list-style: none;
  margin: 0.2rem 0;
}

.outline-row {
  display: flex;
  align-items: center;
  gap: 0.35rem;
  line-height: 1.5;
}

.outline-toggle {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 1.5rem;
  height: 1.5rem;
  padding: 0;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: var(--vp-c-text-2);
  cursor: pointer;
  flex-shrink: 0;
  transition: color 0.15s, background-color 0.15s;
}

.outline-toggle:hover {
  color: var(--vp-c-brand-1);
  background-color: var(--vp-c-bg);
}

.outline-chevron {
  display: block;
  transition: transform 0.18s ease;
}

.outline-chevron.open {
  transform: rotate(90deg);
}

.outline-bullet {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 1.5rem;
  color: var(--vp-c-text-3);
  flex-shrink: 0;
}

.outline-link {
  color: var(--vp-c-text-2);
  font-size: 0.9rem;
  text-decoration: none;
  transition: color 0.15s;
}

.outline-link:hover {
  color: var(--vp-c-brand-1);
}

.outline-node.level-1 > .outline-row > .outline-link {
  color: var(--vp-c-text-1);
  font-size: 0.94rem;
  font-weight: 500;
}

.outline-node.level-2 > .outline-row > .outline-link {
  font-size: 0.88rem;
}

.outline-node.level-3 > .outline-row > .outline-link,
.outline-node.level-4 > .outline-row > .outline-link {
  font-size: 0.84rem;
  color: var(--vp-c-text-3);
}

.outline-node.level-3 > .outline-row > .outline-link:hover,
.outline-node.level-4 > .outline-row > .outline-link:hover {
  color: var(--vp-c-brand-1);
}

.outline-row.matched > .outline-link {
  color: var(--vp-c-brand-1);
  font-weight: 600;
}

.outline-children {
  margin: 0.15rem 0 0.25rem 0.72rem;
  padding-left: 0.85rem;
  border-left: 1px dashed var(--vp-c-divider);
}
</style>
