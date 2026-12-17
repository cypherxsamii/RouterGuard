/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_PORTAL?: "user" | "admin";
  readonly VITE_API_BASE_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
