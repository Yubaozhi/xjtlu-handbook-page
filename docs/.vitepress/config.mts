import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitepress'
import { redlinkPlugin } from './redlink.mts'
import { generateSidebar } from './sidebar.mts'

const docsDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

// https://vitepress.dev/reference/site-config
export default defineConfig({
  title: "XJTLU-handbook",
  description: "A handbook for XJTLUers.",
  ignoreDeadLinks: true,
  markdown: {
    config(md) {
      md.use(redlinkPlugin, { docsDir })
    }
  },
  themeConfig: {
    // https://vitepress.dev/reference/default-theme-config
    nav: [
      { text: '首页', link: '/' },
      { text: '目录', link: '/catalog' }
    ],
    sidebar: generateSidebar(docsDir),

    search: {
      provider: 'local'
    },

    socialLinks: [
      { icon: 'github', link: 'https://github.com/Yubaozhi/xjtlu-handbook' }
    ],

    footer: {
      message: '采用 <a href="https://creativecommons.org/licenses/by-sa/4.0/legalcode.zh-hans" target="_blank" rel="noopener noreferrer">CC BY-SA 4.0</a> 许可协议发布',
      copyright: 'Copyright © Yubaozhi'
    }
  }
})
