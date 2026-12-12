import { bindings, defineConfig, defineWorker } from "cf/config";

export default defineConfig({
  worker: defineWorker({
    name: "jianlin",
    entrypoint: "vinext/server/fetch-handler",
    compatibilityDate: "2026-12-12",
    assets: {
      htmlHandling: "none",
      notFoundHandling: "none",
      runWorkerFirst: ["/*", "!/_next/static/*", "!/*/_next/static/*"],
    },
    env: {
      ASSETS: bindings.assets(),
      // 以下設定的值不寫在設定檔裡：本機開發放在 .dev.vars，
      // 部署後用 Cloudflare 的 secret 設定（名稱與 Vercel 上的環境變數相同）
      AWS_ACCESS_KEY_ID: bindings.secret(),
      AWS_SECRET_ACCESS_KEY: bindings.secret(),
      AWS_S3_BUCKET: bindings.secret(),
      AWS_S3_REGION: bindings.secret(),
      AWS_S3_PREFIX: bindings.secret(),
      JWT_SECRET: bindings.secret(),
      API_GATEWAY_URL: bindings.secret(),
      API_GATEWAY_API_KEY: bindings.secret(),
      CONTACT_EMAIL_RECEIVERS: bindings.secret(),
    },
  }),
});
