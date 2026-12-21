import fs from 'node:fs'
import path from 'node:path'
import type MarkdownIt from 'markdown-it'

const IGNORED_DIRS = new Set(['.vitepress', 'public', 'node_modules', '.git', '.obsidian', 'dist', 'cache'])
const PAGE_EXT_RE = /\.(md|html?)$/i
const HAS_EXT_RE = /\/[^/]+\.[a-z0-9]{1,8}$/i

export function isUnpublishedMarkdown(filePath: string): boolean {
  try {
    const content = fs.readFileSync(filePath, 'utf-8')
    const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---/)
    if (!match) return true
    const frontmatter = match[1]
    if (/^\s*draft\s*:\s*["']?true["']?\s*$/im.test(frontmatter)) return true
    return !/^\s*publish\s*:\s*["']?true["']?\s*$/im.test(frontmatter)
  } catch {
    return true
  }
}

function walkMarkdownFiles(dir: string, baseDir = dir): string[] {
  const results: string[] = []
  if (!fs.existsSync(dir)) return results

  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (IGNORED_DIRS.has(entry.name)) continue
    const fullPath = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      results.push(...walkMarkdownFiles(fullPath, baseDir))
    } else if (entry.isFile() && entry.name.endsWith('.md')) {
      const rel = path.relative(baseDir, fullPath).split(path.sep).join('/')
      results.push(rel)
    }
  }
  return results
}

function normalizeRoute(routePath: string): string {
  let clean = routePath.replace(PAGE_EXT_RE, '')
  if (!clean.startsWith('/')) clean = '/' + clean
  clean = clean.replace(/\/+$/, '') || '/'
  return clean
}

export function getDraftExcludes(docsDir: string): string[] {
  const mdFiles = walkMarkdownFiles(docsDir)
  return mdFiles.filter((rel) => isUnpublishedMarkdown(path.join(docsDir, rel)))
}

export function getPublishedRoutes(docsDir: string): Set<string> {
  const routes = new Set<string>()
  const mdFiles = walkMarkdownFiles(docsDir)

  for (const rel of mdFiles) {
    if (isUnpublishedMarkdown(path.join(docsDir, rel))) continue
    const normalized = normalizeRoute('/' + rel)
    routes.add(normalized)
    if (normalized === '/index') {
      routes.add('/')
    } else if (normalized.endsWith('/index')) {
      routes.add(normalized.slice(0, -'/index'.length) || '/')
    }
  }
  return routes
}

export function redlinkPlugin(md: MarkdownIt, options: { docsDir: string }) {
  const { docsDir } = options
  let cachedRoutes: Set<string> | null = null
  let lastScan = 0

  const getRoutes = () => {
    const now = Date.now()
    // 生产构建缓存一次；本地开发每 2 秒刷新，方便即时看到草稿转正后的变化
    const ttl = process.env.NODE_ENV === 'production' ? Infinity : 2000
    if (!cachedRoutes || now - lastScan > ttl) {
      cachedRoutes = getPublishedRoutes(docsDir)
      lastScan = now
    }
    return cachedRoutes
  }

  const defaultRender =
    md.renderer.rules.link_open ||
    ((tokens, idx, opts, _env, self) => self.renderToken(tokens, idx, opts))

  md.renderer.rules.link_open = (tokens, idx, opts, env, self) => {
    const token = tokens[idx]
    const href = token.attrGet('href')

    if (
      href &&
      !/^(https?:|mailto:|tel:|javascript:|data:|\/\/|#)/i.test(href)
    ) {
      const pathPart = href.split(/[?#]/)[0]
      if (pathPart) {
        let decoded = pathPart
        try {
          decoded = decodeURIComponent(pathPart)
        } catch {
          // 保留原始路径
        }

        // 跳过图片、PDF 等非页面静态资源链接
        const isPageLink = !HAS_EXT_RE.test(decoded) || PAGE_EXT_RE.test(decoded)
        if (isPageLink) {
          let resolved: string
          if (decoded.startsWith('/')) {
            resolved = decoded
          } else {
            const currentFile: string = env?.relativePath || ''
            const currentDir = currentFile
              ? path.posix.dirname('/' + currentFile.split(path.sep).join('/'))
              : '/'
            resolved = path.posix.resolve(currentDir, decoded)
          }

          const targetRoute = normalizeRoute(resolved)
          const published = getRoutes()

          if (!published.has(targetRoute)) {
            token.attrJoin('class', 'redlink')
            if (!token.attrGet('title')) {
              token.attrSet('title', '该页面尚未发布')
            }
          }
        }
      }
    }

    return defaultRender(tokens, idx, opts, env, self)
  }
}
