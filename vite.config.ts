import path from "path"
import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { defineConfig, loadEnv } from "vite"

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  // Settings from the environment or from .env.local (not committed). Only
  // VITE_* variables reach the browser's code: these stay here.
  const env = loadEnv(mode, import.meta.dirname, "")
  // The qBittorrent WebUI that /api is forwarded to.
  const qbtUrl = (env.QBT_URL || "http://localhost:8080").replace(/\/+$/, "")
  // Gemini, for the clean titles of movies and TV shows (src/api/titles.ts).
  const geminiKey = env.GEMINI_API_KEY
  const geminiModel = env.GEMINI_MODEL || "gemini-flash-lite-latest"

  return {
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: {
        "@": path.resolve(import.meta.dirname, "./src"),
      },
    },
    server: {
      proxy: {
        // The UI calls /api/v2/... on its own origin. qBittorrent answers 401
        // unless Host carries its own port and, for its CSRF check, Origin and
        // Referer (when sent) match Host: point all three at qBittorrent.
        // `vite preview` uses this proxy too (preview.proxy defaults to it).
        "/api": {
          target: qbtUrl,
          changeOrigin: true, // rewrites Host
          configure: (proxy) => {
            proxy.on("proxyReq", (proxyReq, req) => {
              if (req.headers.origin) proxyReq.setHeader("Origin", qbtUrl)
              if (req.headers.referer) {
                proxyReq.setHeader("Referer", `${qbtUrl}/`)
              }
            })
          },
        },
        // The UI posts to /ai/titles; this forwards it to Gemini with the API
        // key, which never reaches the browser. Without a key there is no
        // route: the UI gets a 404 and shows the release names. Unlike Caddy,
        // no login check: the dev server answers only on this machine.
        ...(geminiKey && {
          "/ai/titles": {
            target: "https://generativelanguage.googleapis.com",
            changeOrigin: true, // rewrites Host
            rewrite: () => `/v1beta/models/${geminiModel}:generateContent`,
            configure: (proxy) => {
              proxy.on("proxyReq", (proxyReq) => {
                proxyReq.setHeader("x-goog-api-key", geminiKey)
                // Nothing of ours goes to Google, qBittorrent's session
                // cookie least of all.
                for (const header of ["cookie", "origin", "referer"]) {
                  proxyReq.removeHeader(header)
                }
              })
            },
          },
        }),
      },
    },
  }
})
