/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_BASE?: string;
  /** 桌面端打包专用 API 根（绝对 URL）；未设置时生产包默认 https://api.clueark.com/api */
  readonly VITE_DESKTOP_API_BASE?: string;
  /** 公开报告页 Web 源（绝对 URL）；打包桌面端未设置时默认 https://clueark.com */
  readonly VITE_PUBLIC_WEB_ORIGIN?: string;
  /** Google OAuth Web Client ID（登录页「使用 Google 继续」） */
  readonly VITE_GOOGLE_CLIENT_ID?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
