import { loadEnv, defineConfig, Modules } from '@medusajs/framework/utils'
import path from 'node:path'
import type { InlineConfig, PluginOption } from 'vite' with { 'resolution-mode': 'import' }

loadEnv(process.env.NODE_ENV || 'development', process.cwd())

// Secrets have NO fallback. Medusa also throws when they are missing in
// production; this makes the failure explicit and early for every environment.
if (!process.env.JWT_SECRET || !process.env.COOKIE_SECRET) {
  throw new Error(
    'JWT_SECRET and COOKIE_SECRET must be set. Generate them with `openssl rand -hex 32` and never commit them.'
  )
}

// The admin dashboard becomes a static bundle at build time and calls this URL
// from the browser. If it is missing the build falls back to
// http://localhost:9000 — which no visitor can reach — and the login page then
// reports "Register an auth provider in your Medusa config". Fail loudly in
// production instead of shipping a dashboard that cannot log in.
if (
  process.env.NODE_ENV === "production" &&
  process.env.DISABLE_MEDUSA_ADMIN !== "true" &&
  !process.env.MEDUSA_BACKEND_URL
) {
  throw new Error(
    "MEDUSA_BACKEND_URL must be set in production (public backend URL, e.g. http://your-domain:9000). " +
      "Without it the admin dashboard is built pointing at http://localhost:9000 and no admin can log in."
  )
}

const REDIS_URL = process.env.REDIS_URL
const useRedis = Boolean(REDIS_URL)

const modules: Record<string, unknown>[] = [
  // --- custom, open-source modules ----------------------------------------
  { resolve: './src/modules/payment-instructions' },
  { resolve: './src/modules/audit-log' },
  { resolve: './src/modules/brand' },
  { resolve: './src/modules/wishlist' },
  { resolve: './src/modules/storefront-content' },
  { resolve: './src/modules/business-profile' },
  { resolve: './src/modules/b2b-lead' },
]

if (useRedis) {
  // Production infrastructure modules (docs.medusajs.com/learn/deployment/general).
  modules.push(
    {
      resolve: '@medusajs/medusa/caching',
      options: {
        providers: [
          {
            resolve: '@medusajs/caching-redis',
            id: 'caching-redis',
            is_default: true,
            options: { redisUrl: process.env.CACHE_REDIS_URL || REDIS_URL },
          },
        ],
      },
    },
    {
      resolve: '@medusajs/medusa/event-bus-redis',
      options: { redisUrl: REDIS_URL },
    },
    {
      resolve: '@medusajs/medusa/workflow-engine-redis',
      options: { redis: { redisUrl: REDIS_URL } },
    },
    {
      resolve: '@medusajs/medusa/locking',
      options: {
        providers: [
          {
            resolve: '@medusajs/medusa/locking-redis',
            id: 'locking-redis',
            is_default: true,
            options: { redisUrl: process.env.LOCKING_REDIS_URL || REDIS_URL },
          },
        ],
      },
    }
  )
}

// Public base URL for uploaded files. Must be reachable from the visitor's
// browser; on this host it is the backend origin, served by nginx too.
const BACKEND_URL = process.env.MEDUSA_BACKEND_URL || 'http://localhost:9000'
// Media is stored OUTSIDE the build output so a rebuild/restart never deletes
// it: apps/backend/static. `medusa build` re-creates .medusa/server, and
// apps/backend/link-static.cjs points <build>/static at this folder.
const UPLOAD_DIR = path.join(process.cwd(), 'static')

if (process.env.S3_BUCKET) {
  // S3-compatible storage (MinIO etc.). Stored URLs then come from the S3
  // bucket, not from this server.
  modules.push({
    resolve: '@medusajs/medusa/file',
    options: {
      providers: [
        {
          resolve: '@medusajs/medusa/file-s3',
          id: 's3',
          options: {
            file_url: process.env.S3_FILE_URL,
            access_key_id: process.env.S3_ACCESS_KEY_ID,
            secret_access_key: process.env.S3_SECRET_ACCESS_KEY,
            region: process.env.S3_REGION || 'us-east-1',
            bucket: process.env.S3_BUCKET,
            endpoint: process.env.S3_ENDPOINT,
            prefix: process.env.S3_PREFIX || 'medusa',
            additional_client_config: { forcePathStyle: true },
          },
        },
      ],
    },
  })
} else {
  // Local disk provider, pointed at the persistent uploads folder.
  modules.push({
    resolve: '@medusajs/medusa/file',
    options: {
      providers: [
        {
          resolve: '@medusajs/medusa/file-local',
          id: 'local',
          options: {
            upload_dir: UPLOAD_DIR,
            private_upload_dir: UPLOAD_DIR,
            backend_url: `${BACKEND_URL.replace(/\/$/, '')}/static`,
          },
        },
      ],
    },
  })
}

module.exports = defineConfig({
  projectConfig: {
    databaseUrl: process.env.DATABASE_URL,
    redisUrl: REDIS_URL,
    // "server" serves the API + Admin, "worker" runs jobs/subscribers/workflows.
    workerMode: (process.env.MEDUSA_WORKER_MODE as
      | 'shared'
      | 'worker'
      | 'server'
      | undefined) || 'shared',
    http: {
      storeCors: process.env.STORE_CORS!,
      adminCors: process.env.ADMIN_CORS!,
      authCors: process.env.AUTH_CORS!,
      jwtSecret: process.env.JWT_SECRET,
      cookieSecret: process.env.COOKIE_SECRET,
    },
    // Medusa forces `Secure` on the session cookie in production
    // (@medusajs/framework http/express-loader -> resolveSessionCookieSecurity).
    // A Secure cookie is dropped by the browser over plain HTTP, so login
    // silently fails until TLS exists. COOKIE_SECURE=false keeps the session
    // working on http://IP; set COOKIE_SECURE=true (or remove it) the moment the
    // domain + HTTPS are live. Never enable it while the admin is HTTP-only.
    cookieOptions: { secure: process.env.COOKIE_SECURE === "true" },
  },
  admin: {
    disable: process.env.DISABLE_MEDUSA_ADMIN === 'true',
    backendUrl: process.env.MEDUSA_BACKEND_URL,
    // The core dashboard has no global injection zone, so the assistant bubble
    // is added to the built index.html by a Vite plugin. This survives every
    // rebuild and appears on core pages (orders, products, settings/users...).
    // The script itself lives in apps/backend/static and is served from the
    // same origin at /static/assistant-bubble.js.
    vite: (config: InlineConfig): InlineConfig => {
      const plugin: PluginOption = {
        name: "pinsin-assistant-bubble",
        transformIndexHtml(html: string) {
          if (html.includes("assistant-bubble.js")) {
            return html
          }
          const tag = '<script src="/static/assistant-bubble.js" defer></script>'
          return html.includes("</body>")
            ? html.replace("</body>", `${tag}</body>`)
            : `${html}${tag}`
        },
      }
      config.plugins = [...(config.plugins ?? []), plugin]
      return config
    },
  },
  modules: modules as never,
})
