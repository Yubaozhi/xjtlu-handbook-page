import fs from 'node:fs'
import path from 'node:path'
import type { DefaultTheme } from 'vitepress'
import { isUnpublishedMarkdown } from './redlink.mts'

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

interface SortableSidebarItem {
  item: DefaultTheme.SidebarItem
  order: number
  text: string
}

function parseFrontmatterMeta(filePath: string): { title?: string; order: number } {
  const fallback = { order: Number.POSITIVE_INFINITY }
  try {
    const raw = fs.readFileSync(filePath, 'utf-8')
    const fmMatch = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/)
    let title: string | undefined
    let order = Number.POSITIVE_INFINITY
    let body = raw

    if (fmMatch) {
      const fm = fmMatch[1]
      body = raw.slice(fmMatch[0].length)

      const titleMatch = fm.match(/^\s*title\s*:\s*(.+?)\s*$/m)
      if (titleMatch) {
        title = titleMatch[1].replace(/^["']|["']$/g, '').trim() || undefined
      }

      const orderMatch = fm.match(/^\s*order\s*:\s*(-?\d+(?:\.\d+)?)\s*$/m)
      if (orderMatch) {
        const parsed = Number(orderMatch[1])
        if (Number.isFinite(parsed)) order = parsed
      }
    }

    if (!title) {
      const headingMatch = body.match(/^#\s+(.+?)\s*$/m)
      if (headingMatch) {
        title = headingMatch[1].trim() || undefined
      }
    }

    return { title, order }
  } catch {
    return fallback
  }
}

function toPosix(relPath: string): string {
  return relPath.split(path.sep).join('/')
}

function sortItems(entries: SortableSidebarItem[]): DefaultTheme.SidebarItem[] {
  entries.sort((a, b) => {
    if (a.order !== b.order) return a.order - b.order
    return a.text.localeCompare(b.text, 'zh-CN', { numeric: true })
  })
  return entries.map((e) => e.item)
}

function scanDirectory(docsDir: string, currentDir: string, isRoot: boolean): DefaultTheme.SidebarItem[] {
  if (!fs.existsSync(currentDir)) return []

  const results: SortableSidebarItem[] = []

  for (const entry of fs.readdirSync(currentDir, { withFileTypes: true })) {
    if (entry.name.startsWith('.')) continue

    const fullPath = path.join(currentDir, entry.name)
    const relPosix = toPosix(path.relative(docsDir, fullPath))

    if (entry.isDirectory()) {
      if (IGNORED_DIRS.has(entry.name)) continue

      const indexFile = path.join(fullPath, 'index.md')
      const hasPublishedIndex =
        fs.existsSync(indexFile) &&
        fs.statSync(indexFile).isFile() &&
        !isUnpublishedMarkdown(indexFile)

      const childItems = scanDirectory(docsDir, fullPath, false)

      if (!hasPublishedIndex && childItems.length === 0) continue

      let text = entry.name
      let order = Number.POSITIVE_INFINITY
      const groupItem: DefaultTheme.SidebarItem = { text }

      if (hasPublishedIndex) {
        const meta = parseFrontmatterMeta(indexFile)
        text = meta.title || entry.name
        order = meta.order
        groupItem.text = text
        groupItem.link = `/${relPosix}/`
      }

      if (childItems.length > 0) {
        groupItem.collapsed = false
        groupItem.items = childItems
      }

      results.push({ item: groupItem, order, text })
      continue
    }

    if (entry.isFile() && entry.name.endsWith('.md')) {
      if (entry.name.toLowerCase() === 'index.md') continue
      if (isUnpublishedMarkdown(fullPath)) continue

      const fallbackTitle = entry.name.slice(0, -3)
      const meta = parseFrontmatterMeta(fullPath)
      const text = meta.title || fallbackTitle
      const link = `/${relPosix.slice(0, -3)}`

      results.push({
        item: { text, link },
        order: meta.order,
        text,
      })
    }
  }

  return sortItems(results)
}

export function generateSidebar(docsDir: string): DefaultTheme.SidebarItem[] {
  return scanDirectory(docsDir, docsDir, true)
}
