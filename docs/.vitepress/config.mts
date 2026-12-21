import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitepress'
import { getDraftExcludes, redlinkPlugin } from './redlink.mts'

const docsDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

// https://vitepress.dev/reference/site-config
export default defineConfig({
  title: "XJTLU-handbook",
  description: "A handbook for XJTLUers by two XJTLU students.",
  ignoreDeadLinks: true,
  srcExclude: getDraftExcludes(docsDir),
  markdown: {
    config(md) {
      md.use(redlinkPlugin, { docsDir })
    }
  },
  themeConfig: {
    // https://vitepress.dev/reference/default-theme-config
    nav: [
      { text: 'Home', link: '/' },
      { text: 'Examples', link: '/markdown-examples' }
    ],

    sidebar: [
      {
        text: 'Examples',
        items: [
          { text: 'Markdown Examples', link: '/markdown-examples' },
          { text: 'Runtime API Examples', link: '/api-examples' }
        ]
      }
    ],

    socialLinks: [
      { icon: 'github', link: 'https://github.com/vuejs/vitepress' }
    ]
  }
})
