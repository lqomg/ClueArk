/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_BASE?: string;
  /** Desktop build-only API root (absolute URL); production default https://api.clueark.com/api when unset */
  readonly VITE_DESKTOP_API_BASE?: string;
  /** Public report page web origin (absolute URL); desktop build defaults to https://clueark.com when unset */
  readonly VITE_PUBLIC_WEB_ORIGIN?: string;
  /** Google OAuth Web Client ID (login page "Continue with Google") */
  readonly VITE_GOOGLE_CLIENT_ID?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
