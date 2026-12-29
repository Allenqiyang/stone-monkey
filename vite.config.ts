import { rename } from 'node:fs/promises'
import { resolve } from 'node:path'
import { defineConfig, type Plugin } from 'vite'

const SHARE_DIR = 'release'

/** 把脚本和样式都塞进 HTML，得到一个双击就能玩的文件 */
function singleFile(name: string): Plugin {
  return {
    name: 'single-file',
    enforce: 'post',
    generateBundle(_, bundle) {
      const html = bundle['index.html']
      if (html?.type !== 'asset') throw new Error('没有找到 index.html')
      let page = String(html.source)
      const scripts: string[] = []
      for (const [file, item] of Object.entries(bundle)) {
        if (item.type === 'chunk') {
          // 代码里若出现 </script 会提前结束标签，需要转义
          scripts.push(`<script type="module">${item.code.replace(/<\/script/gi, '<\\/script')}</script>`)
        } else if (file.endsWith('.css')) {
          page = page.replace('</head>', () => `<style>${item.source}</style></head>`)
        } else continue
        delete bundle[file]
      }
      if (scripts.length !== 1) throw new Error(`应当只有一个脚本，实际有 ${scripts.length} 个`)
      page = page.replace(/<script\b[^>]*\bsrc=[^>]*><\/script>/g, '').replace(/<link\b[^>]*rel="(?:stylesheet|modulepreload)"[^>]*>/g, '')
      html.source = page.replace('</body>', () => `${scripts[0]}</body>`)
      const rest = Object.keys(bundle).filter((file) => file !== 'index.html')
      if (rest.length > 0) throw new Error(`还有文件没有内嵌：${rest.join('、')}`)
    },
    async closeBundle() {
      await rename(resolve(SHARE_DIR, 'index.html'), resolve(SHARE_DIR, `${name}.html`))
    },
  }
}

// npm run share：生成单文件版；其余命令不受影响
export default defineConfig(({ mode }) => ({
  server: { port: 5220, strictPort: true },
  plugins: mode === 'share' ? [singleFile('石猴行')] : [],
  build: {
    chunkSizeWarningLimit: 6000,
    ...(mode === 'share' && { outDir: SHARE_DIR, assetsInlineLimit: () => true, cssCodeSplit: false, modulePreload: false }),
  },
}))
