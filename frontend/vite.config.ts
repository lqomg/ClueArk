import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src'),
    },
  },
  optimizeDeps: {
    // tauri:dev 经 Vite 加载；预构建避免 WebView 里动态 import 包名解析失败
    include: [
      '@tauri-apps/api/core',
      '@tauri-apps/api/event',
      '@tauri-apps/api/window',
      '@tauri-apps/plugin-notification',
      '@tauri-apps/plugin-autostart',
      '@tauri-apps/plugin-store',
      '@tauri-apps/plugin-opener',
    ],
  },
  server: {
    port: 5173,
    // tauri:dev 时 Cargo 会锁定 target 下产物；Windows 上 Vite 监听会 EBUSY
    watch: {
      ignored: ['**/src-tauri/target/**', '**/src-tauri/gen/**'],
    },
    proxy: {
      '/api': {
        target: 'https://clueark.com',
        changeOrigin: true,
      },
      // 专题 / 进展分享 OG HTML（生产由 gateway /s/t|d/:id 反代；本地改写到 API）
      '/s/t': {
        target: 'https://clueark.com',
        changeOrigin: true,
        rewrite: (p) => p.replace(/^\/s\/t\//, '/api/public/share/topics/'),
      },
      '/s/d': {
        target: 'https://clueark.com',
        changeOrigin: true,
        rewrite: (p) => p.replace(/^\/s\/d\//, '/api/public/share/developments/'),
      },
      // Socket.IO 引擎路径；namespace /notifications 仍由 backend 处理
      '/socket.io': {
        target: 'https://clueark.com',
        ws: true,
        changeOrigin: true,
      },
    },
  },
});
