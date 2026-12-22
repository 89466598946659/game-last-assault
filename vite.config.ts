import { defineConfig } from 'vite'

export default defineConfig({
  build: {
    // 短音效和小图片也单独输出，不内联进入口脚本。
    assetsInlineLimit: 0,
    rollupOptions: {
      output: {
        // 引擎单独成包：体积大但很少变，更新游戏代码后浏览器仍可用缓存。
        manualChunks: { phaser: ['phaser'] },
      },
    },
    // Phaser 压缩后约 1.2 MB 且无法再拆，阈值按它设定。
    chunkSizeWarningLimit: 1300,
  },
})
