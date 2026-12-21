import fs from 'node:fs'
import path from 'node:path'
import process from 'node:process'

const IGNORED_NAMES = new Set(['.DS_Store', 'Thumbs.db', 'desktop.ini'])
const IGNORED_TOP_DIRS = new Set(['.vitepress', 'public'])
const IGNORED_ROOT_FILES = new Set(['catalog.md'])

function parseArgs(argv) {
  const args = {
    files: null,
    docsDir: path.resolve(process.cwd(), 'docs'),
    vaultDir: path.resolve(process.cwd(), '.vault-tmp'),
    summary: null,
  }

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === '--files' && argv[i + 1]) {
      args.files = path.resolve(process.cwd(), argv[++i])
    } else if (arg === '--docs-dir' && argv[i + 1]) {
      args.docsDir = path.resolve(process.cwd(), argv[++i])
    } else if (arg === '--vault-dir' && argv[i + 1]) {
      args.vaultDir = path.resolve(process.cwd(), argv[++i])
    } else if (arg === '--summary' && argv[i + 1]) {
      args.summary = path.resolve(process.cwd(), argv[++i])
    } else if (arg === '--help' || arg === '-h') {
      console.log(
        'Usage: node scripts/backport-to-vault.mjs --files <list-file> [--docs-dir <dir>] [--vault-dir <dir>] [--summary <file>]'
      )
      process.exit(0)
    }
  }

  return args
}

function toPosix(p) {
  return p.split(path.sep).join('/')
}

function shouldIgnoreRel(relPosix) {
  const segments = relPosix.split('/')
  if (segments.some((s) => IGNORED_NAMES.has(s))) return true
  if (IGNORED_TOP_DIRS.has(segments[0])) return true
  if (segments.length === 1 && IGNORED_ROOT_FILES.has(segments[0].toLowerCase())) return true
  return false
}

function ensurePublishFrontmatter(rawContent) {
  const fmMatch = rawContent.match(/^---\r?\n([\s\S]*?)\r?\n---(\r?\n|$)/)
  if (!fmMatch) {
    const nl = rawContent.includes('\r\n') ? '\r\n' : '\n'
    return `---${nl}publish: true${nl}---${nl}${nl}${rawContent}`
  }

  const newline = fmMatch[0].includes('\r\n') ? '\r\n' : '\n'
  const lines = fmMatch[1].split(/\r?\n/)
  let hasPublish = false

  const updatedLines = lines.map((line) => {
    if (/^\s*draft\s*:\s*["']?true["']?\s*$/i.test(line)) {
      return 'draft: false'
    }
    if (/^\s*publish\s*:/i.test(line)) {
      hasPublish = true
      return 'publish: true'
    }
    return line
  })

  if (!hasPublish) {
    updatedLines.push('publish: true')
  }

  const closingNl = fmMatch[2] || ''
  const rest = rawContent.slice(fmMatch[0].length)
  return `---${newline}${updatedLines.join(newline)}${newline}---${closingNl}${rest}`
}

function buildSummary({ docsDir, vaultDir, added, updated, unchanged, ignored }) {
  const lines = [
    '### Page → Obsidian Vault Backport Summary',
    '',
    `- **Docs Source**: \`${docsDir}\``,
    `- **Vault Target**: \`${vaultDir}\``,
    '',
    '| Category | Count |',
    '| :--- | ---: |',
    `| Added | ${added.length} |`,
    `| Updated | ${updated.length} |`,
    `| Unchanged | ${unchanged.length} |`,
    `| Ignored | ${ignored.length} |`,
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
  appendList('Unchanged', unchanged)
  appendList('Ignored', ignored)

  return lines.join('\n')
}

function main() {
  const args = parseArgs(process.argv.slice(2))

  if (!args.files || !fs.existsSync(args.files)) {
    console.error(`Changed files list does not exist: ${args.files}`)
    process.exit(1)
  }

  if (!fs.existsSync(args.vaultDir) || !fs.statSync(args.vaultDir).isDirectory()) {
    console.error(`Vault directory does not exist: ${args.vaultDir}`)
    process.exit(1)
  }

  const rawList = fs.readFileSync(args.files, 'utf-8')
  const entries = rawList
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)

  const added = []
  const updated = []
  const unchanged = []
  const ignored = []

  const seen = new Set()

  for (const entry of entries) {
    const normalized = toPosix(entry).replace(/^\.\//, '')
    if (seen.has(normalized)) continue
    seen.add(normalized)

    if (!normalized.startsWith('docs/')) {
      ignored.push(normalized)
      continue
    }

    const relPosix = normalized.slice('docs/'.length)
    if (!relPosix || shouldIgnoreRel(relPosix)) {
      ignored.push(normalized)
      continue
    }

    const srcPath = path.join(args.docsDir, ...relPosix.split('/'))
    if (!fs.existsSync(srcPath) || !fs.statSync(srcPath).isFile()) {
      ignored.push(normalized)
      continue
    }

    const destPath = path.join(args.vaultDir, ...relPosix.split('/'))
    let outBuffer

    if (relPosix.toLowerCase().endsWith('.md')) {
      const content = fs.readFileSync(srcPath, 'utf-8')
      const normalizedContent = ensurePublishFrontmatter(content)
      outBuffer = Buffer.from(normalizedContent, 'utf-8')
    } else {
      outBuffer = fs.readFileSync(srcPath)
    }

    if (!fs.existsSync(destPath)) {
      fs.mkdirSync(path.dirname(destPath), { recursive: true })
      fs.writeFileSync(destPath, outBuffer)
      added.push(relPosix)
      continue
    }

    const existingBuffer = fs.readFileSync(destPath)
    if (existingBuffer.equals(outBuffer)) {
      unchanged.push(relPosix)
    } else {
      fs.writeFileSync(destPath, outBuffer)
      updated.push(relPosix)
    }
  }

  const report = buildSummary({
    docsDir: args.docsDir,
    vaultDir: args.vaultDir,
    added,
    updated,
    unchanged,
    ignored,
  })

  if (args.summary) {
    fs.mkdirSync(path.dirname(args.summary), { recursive: true })
    fs.writeFileSync(args.summary, report, 'utf-8')
  }

  console.log(report)
}

main()
