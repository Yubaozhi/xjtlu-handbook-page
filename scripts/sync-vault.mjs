import fs from 'node:fs'
import path from 'node:path'
import process from 'node:process'

const IGNORED_NAMES = new Set([
  '.git',
  '.obsidian',
  '.trash',
  '.vitepress',
  'node_modules',
  'draft',
  'drafts',
  'templates',
  'package.json',
  'package-lock.json',
  'LICENSE',
  'README.md',
  '.gitignore',
  '.DS_Store',
  'Thumbs.db',
  'desktop.ini',
])

const ALWAYS_PROTECTED_DIRS = new Set(['.vitepress', 'public'])

function parseArgs(argv) {
  const args = {
    source: path.resolve(process.cwd(), '../xjtlu-handbook'),
    target: path.resolve(process.cwd(), 'docs'),
    dryRun: false,
    summary: null,
  }

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === '--source' && argv[i + 1]) {
      args.source = path.resolve(process.cwd(), argv[++i])
    } else if (arg === '--target' && argv[i + 1]) {
      args.target = path.resolve(process.cwd(), argv[++i])
    } else if (arg === '--summary' && argv[i + 1]) {
      args.summary = path.resolve(process.cwd(), argv[++i])
    } else if (arg === '--dry-run') {
      args.dryRun = true
    } else if (arg === '--help' || arg === '-h') {
      console.log(
        'Usage: node scripts/sync-vault.mjs [--source <dir>] [--target <dir>] [--dry-run] [--summary <file>]'
      )
      process.exit(0)
    }
  }

  return args
}

function toPosix(relPath) {
  return relPath.split(path.sep).join('/')
}

function isPublishedMarkdown(filePath) {
  try {
    const content = fs.readFileSync(filePath, 'utf-8')
    const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---/)
    if (!match) return false
    const frontmatter = match[1]
    if (/^\s*draft\s*:\s*["']?true["']?\s*$/im.test(frontmatter)) return false
    return /^\s*publish\s*:\s*["']?true["']?\s*$/im.test(frontmatter)
  } catch {
    return false
  }
}

function isProtectedPath(relPosix) {
  if (relPosix === 'catalog.md') return true
  const topSegment = relPosix.split('/')[0]
  return ALWAYS_PROTECTED_DIRS.has(topSegment)
}

function collectSourceFiles(rootDir, currentDir = rootDir, result = { files: new Map(), skippedDrafts: [] }) {
  for (const entry of fs.readdirSync(currentDir, { withFileTypes: true })) {
    if (IGNORED_NAMES.has(entry.name)) continue
    const fullPath = path.join(currentDir, entry.name)
    const relPosix = toPosix(path.relative(rootDir, fullPath))

    if (entry.isDirectory()) {
      collectSourceFiles(rootDir, fullPath, result)
    } else if (entry.isFile()) {
      if (relPosix === 'catalog.md') continue
      if (entry.name.endsWith('.md') && !isPublishedMarkdown(fullPath)) {
        result.skippedDrafts.push(relPosix)
        continue
      }
      result.files.set(relPosix, fullPath)
    }
  }
  return result
}

function collectTargetFiles(rootDir, currentDir = rootDir, files = []) {
  if (!fs.existsSync(currentDir)) return files

  for (const entry of fs.readdirSync(currentDir, { withFileTypes: true })) {
    const fullPath = path.join(currentDir, entry.name)
    const relPosix = toPosix(path.relative(rootDir, fullPath))

    if (entry.isDirectory()) {
      if (ALWAYS_PROTECTED_DIRS.has(relPosix.split('/')[0])) continue
      collectTargetFiles(rootDir, fullPath, files)
    } else if (entry.isFile()) {
      if (isProtectedPath(relPosix)) continue
      files.push({ relPosix, fullPath })
    }
  }
  return files
}

function pruneEmptyDirs(rootDir, currentDir = rootDir) {
  if (!fs.existsSync(currentDir)) return

  for (const entry of fs.readdirSync(currentDir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue
    const fullPath = path.join(currentDir, entry.name)
    const relPosix = toPosix(path.relative(rootDir, fullPath))
    if (ALWAYS_PROTECTED_DIRS.has(relPosix.split('/')[0])) continue

    pruneEmptyDirs(rootDir, fullPath)
    if (fs.readdirSync(fullPath).length === 0) {
      fs.rmdirSync(fullPath)
    }
  }
}

function buildMarkdownSummary({ contentRoot, targetDir, dryRun, added, updated, deleted, unchanged, skippedDrafts }) {
  const lines = [
    `### ${dryRun ? '[Dry Run] ' : ''}Obsidian Vault Sync Summary`,
    '',
    `- **Source**: \`${contentRoot}\``,
    `- **Target**: \`${targetDir}\``,
    '',
    '| Category | Count |',
    '| :--- | ---: |',
    `| Added | ${added.length} |`,
    `| Updated | ${updated.length} |`,
    `| Deleted | ${deleted.length} |`,
    `| Unchanged | ${unchanged.length} |`,
    `| Skipped (Draft or Missing \`publish: true\`) | ${skippedDrafts.length} |`,
    '',
  ]

  const appendList = (title, items) => {
    if (items.length === 0) return
    lines.push(`#### ${title}`)
    for (const item of items.sort()) {
      lines.push(`- \`${item}\``)
    }
    lines.push('')
  }

  appendList('Added', added)
  appendList('Updated', updated)
  appendList('Deleted', deleted)
  appendList('Skipped (Draft or Missing `publish: true`)', skippedDrafts)

  return lines.join('\n')
}

function main() {
  const args = parseArgs(process.argv.slice(2))

  if (!fs.existsSync(args.source) || !fs.statSync(args.source).isDirectory()) {
    console.error(`Source directory does not exist: ${args.source}`)
    process.exit(1)
  }

  const contentRoot = args.source

  const { files: sourceFiles, skippedDrafts } = collectSourceFiles(contentRoot)

  const added = []
  const updated = []
  const deleted = []
  const unchanged = []

  for (const [relPosix, srcPath] of sourceFiles.entries()) {
    const destPath = path.join(args.target, ...relPosix.split('/'))
    const srcBuffer = fs.readFileSync(srcPath)

    if (!fs.existsSync(destPath)) {
      added.push(relPosix)
      if (!args.dryRun) {
        fs.mkdirSync(path.dirname(destPath), { recursive: true })
        fs.writeFileSync(destPath, srcBuffer)
      }
      continue
    }

    const destBuffer = fs.readFileSync(destPath)
    if (srcBuffer.equals(destBuffer)) {
      unchanged.push(relPosix)
    } else {
      updated.push(relPosix)
      if (!args.dryRun) {
        fs.writeFileSync(destPath, srcBuffer)
      }
    }
  }

  const targetFiles = collectTargetFiles(args.target)
  for (const { relPosix, fullPath } of targetFiles) {
    if (!sourceFiles.has(relPosix)) {
      deleted.push(relPosix)
      if (!args.dryRun) {
        fs.unlinkSync(fullPath)
      }
    }
  }

  if (!args.dryRun) {
    pruneEmptyDirs(args.target)
  }

  const report = buildMarkdownSummary({
    contentRoot,
    targetDir: args.target,
    dryRun: args.dryRun,
    added,
    updated,
    deleted,
    unchanged,
    skippedDrafts,
  })

  if (args.summary) {
    fs.mkdirSync(path.dirname(args.summary), { recursive: true })
    fs.writeFileSync(args.summary, report, 'utf-8')
  }

  console.log(report)
}

main()
