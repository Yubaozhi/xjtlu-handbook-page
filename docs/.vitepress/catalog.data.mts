import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const IGNORED_DIRS = new Set([
  '.vitepress',
  'public',
  'assets',
  'images',
  'node_modules',
  '.git',
  '.obsidian',
  'dist',
  'cache',
])

export interface CatalogHeadingNode {
  level: number
  text: string
  slug: string
  children: CatalogHeadingNode[]
}

export interface CatalogArticle {
  title: string
  link: string
  relPath: string
  order: number
  hasH1: boolean
  headingCount: number
  outline: CatalogHeadingNode[]
}

export interface CatalogGroup {
  name: string
  key: string
  order: number
  link?: string
  articles: CatalogArticle[]
}

export interface CatalogData {
  groups: CatalogGroup[]
  totalArticles: number
}

function toPosix(relPath: string): string {
  return relPath.split(path.sep).join('/')
}

function stripInlineMarkdown(text: string): string {
  return text
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/_([^_]+)_/g, '$1')
    .replace(/~~([^~]+)~~/g, '$1')
    .replace(/<[^>]+>/g, '')
    .replace(/\s+\{#[^}]+\}\s*$/, '')
    .trim()
}

// Compatible with VitePress / @mdit-vue/shared default slugify
function slugify(input: string): string {
  return input
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\u2000-\u206F\u2E00-\u2E7F\\'!"#$%&()*+,./:;<=>?@[\]^`{|}~]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^(\d)/, '_$1')
    .replace(/^-+|-+$/g, '')
    .toLowerCase()
}

function parseMarkdown(filePath: string, fallbackTitle: string): {
  title: string
  order: number
  hasH1: boolean
  headingCount: number
  outline: CatalogHeadingNode[]
} {
  try {
    const raw = fs.readFileSync(filePath, 'utf-8')
    const fmMatch = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/)
    let frontmatterTitle: string | undefined
    let order = Number.POSITIVE_INFINITY
    let body = raw

    if (fmMatch) {
      const fm = fmMatch[1]
      body = raw.slice(fmMatch[0].length)

      const titleMatch = fm.match(/^\s*title\s*:\s*(.+?)\s*$/m)
      if (titleMatch) {
        frontmatterTitle = titleMatch[1].replace(/^["']|["']$/g, '').trim() || undefined
      }

      const orderMatch = fm.match(/^\s*order\s*:\s*(-?\d+(?:\.\d+)?)\s*$/m)
      if (orderMatch) {
        const parsed = Number(orderMatch[1])
        if (Number.isFinite(parsed)) order = parsed
      }
    }

    const outline: CatalogHeadingNode[] = []
    const stack: CatalogHeadingNode[] = []
    const slugCounts = new Map<string, number>()
    const h1Titles: string[] = []
    let headingCount = 0
    let inFence = false
    let fenceChar = ''
    let fenceLen = 0

    for (const line of body.split(/\r?\n/)) {
      const fenceMatch = line.match(/^\s*(`{3,}|~{3,})/)
      if (fenceMatch) {
        const marker = fenceMatch[1]
        if (!inFence) {
          inFence = true
          fenceChar = marker[0]
          fenceLen = marker.length
        } else if (
          marker[0] === fenceChar &&
          marker.length >= fenceLen &&
          /^\s*(`{3,}|~{3,})\s*$/.test(line)
        ) {
          inFence = false
          fenceChar = ''
          fenceLen = 0
        }
        continue
      }
      if (inFence) continue

      const hMatch = line.match(/^(#{1,4})\s+(.+?)\s*#*\s*$/)
      if (!hMatch) continue

      const level = hMatch[1].length
      const customIdMatch = hMatch[2].match(/\s+\{#([^}\s]+)\}\s*$/)
      const text = stripInlineMarkdown(hMatch[2])
      if (!text) continue

      if (level === 1) h1Titles.push(text)

      const baseSlug = customIdMatch ? customIdMatch[1] : slugify(text)
      const count = slugCounts.get(baseSlug) ?? 0
      slugCounts.set(baseSlug, count + 1)
      const slug = count === 0 ? baseSlug : `${baseSlug}-${count}`

      const node: CatalogHeadingNode = { level, text, slug, children: [] }
      headingCount += 1

      while (stack.length > 0 && stack[stack.length - 1].level >= level) {
        stack.pop()
      }
      if (stack.length > 0) {
        stack[stack.length - 1].children.push(node)
      } else {
        outline.push(node)
      }
      stack.push(node)
    }

    const title =
      frontmatterTitle ||
      (h1Titles.length === 1 ? h1Titles[0] : fallbackTitle)

    return {
      title,
      order,
      hasH1: outline.some((n) => n.level === 1),
      headingCount,
      outline,
    }
  } catch {
    return {
      title: fallbackTitle,
      order: Number.POSITIVE_INFINITY,
      hasH1: false,
      headingCount: 0,
      outline: [],
    }
  }
}

function collectArticles(docsDir: string, currentDir: string, out: CatalogArticle[] = []): CatalogArticle[] {
  if (!fs.existsSync(currentDir)) return out

  for (const entry of fs.readdirSync(currentDir, { withFileTypes: true })) {
    if (entry.name.startsWith('.')) continue
    const fullPath = path.join(currentDir, entry.name)
    const relPosix = toPosix(path.relative(docsDir, fullPath))

    if (entry.isDirectory()) {
      if (IGNORED_DIRS.has(entry.name)) continue
      collectArticles(docsDir, fullPath, out)
      continue
    }

    if (entry.isFile() && entry.name.endsWith('.md')) {
      const lower = relPosix.toLowerCase()
      if (lower === 'index.md' || lower === 'catalog.md') continue

      const fallbackTitle = entry.name.slice(0, -3)
      const { title, order, hasH1, headingCount, outline } = parseMarkdown(fullPath, fallbackTitle)
      const isSubIndex = entry.name.toLowerCase() === 'index.md'
      const link = isSubIndex
        ? `/${relPosix.slice(0, -'index.md'.length)}`
        : `/${relPosix.slice(0, -3)}`

      out.push({
        title,
        link,
        relPath: relPosix,
        order,
        hasH1,
        headingCount,
        outline,
      })
    }
  }

  return out
}

function sortByOrderThenTitle<T extends { order: number }>(
  items: T[],
  getTitle: (item: T) => string
): T[] {
  return items.sort((a, b) => {
    if (a.order !== b.order) return a.order - b.order
    return getTitle(a).localeCompare(getTitle(b), 'zh-CN', { numeric: true })
  })
}

function buildCatalog(docsDir: string): CatalogData {
  const articles = collectArticles(docsDir, docsDir)
  const groupMap = new Map<string, CatalogGroup>()

  for (const article of articles) {
    const parts = article.relPath.split('/')
    const isRootFile = parts.length === 1
    const groupKey = isRootFile ? '__root__' : parts[0]

    if (!groupMap.has(groupKey)) {
      let name = isRootFile ? '综合' : groupKey
      let order = Number.POSITIVE_INFINITY
      let link: string | undefined

      if (!isRootFile) {
        const subIndexPath = path.join(docsDir, groupKey, 'index.md')
        if (fs.existsSync(subIndexPath) && fs.statSync(subIndexPath).isFile()) {
          const meta = parseMarkdown(subIndexPath, groupKey)
          name = meta.title
          order = meta.order
          link = `/${groupKey}/`
        }
      }

      groupMap.set(groupKey, {
        key: groupKey,
        name,
        order,
        link,
        articles: [],
      })
    }

    groupMap.get(groupKey)!.articles.push(article)
  }

  const groups = Array.from(groupMap.values())
  for (const group of groups) {
    sortByOrderThenTitle(group.articles, (a) => a.title)
  }
  sortByOrderThenTitle(groups, (g) => g.name)

  return {
    groups,
    totalArticles: articles.length,
  }
}

export declare const data: CatalogData

export default {
  watch: ['../*.md', '../**/*.md'],
  load(): CatalogData {
    const docsDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
    return buildCatalog(docsDir)
  },
}
