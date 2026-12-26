import { defineConfig } from 'vite'

export default defineConfig({
  build: {
    // 短音效和小图片也单独输出，不内联进入口脚本。
    assetsInlineLimit: 0,
  },
})
