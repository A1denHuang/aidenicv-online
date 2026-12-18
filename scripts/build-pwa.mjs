// ICer PWA：构建后生成 manifest、Service Worker、离线页和可离线下载的页面清单。
// 运行顺序：Quartz build → vendor-katex → build-quiz-data → build-pwa（见 package.json）。
// 所有路径都相对站点根目录，部署在 aidenicv.online 根目录或 github.io/aidenicv-online/ 子路径下都能用。
import { createHash } from "node:crypto"
import { readFile, readdir, writeFile } from "node:fs/promises"
import path from "node:path"

const projectRoot = process.cwd()
const out = path.join(projectRoot, "public")
const APP_NAME = "ICer"

async function walk(dir, base = "") {
  const files = []
  for (const e of await readdir(path.join(dir, base), { withFileTypes: true })) {
    const rel = base ? `${base}/${e.name}` : e.name
    if (e.isDirectory()) files.push(...(await walk(dir, rel)))
    else if (e.isFile()) files.push(rel)
  }
  return files
}

const all = await walk(out)

// ---------- 1. 页面清单（供“下载全部内容”使用） ----------
const pages = []
for (const f of all.filter((f) => f.endsWith(".html"))) {
  if (f === "404.html" || f === "offline.html") continue
  const html = await readFile(path.join(out, f), "utf8")
  if (/http-equiv="refresh"/i.test(html)) continue // 别名跳转页
  // 与 Quartz 站内链接的写法一致：a/index.html → a/，a/b.html → a/b
  const url =
    f === "index.html" ? "./" : f.replace(/(^|\/)index\.html$/, "$1").replace(/\.html$/, "")
  pages.push(url)
}
pages.sort()

// ---------- 2. 安装后立即缓存的核心资源 ----------
const isCore = (f) =>
  /^(index|component)-[0-9a-f]+\.css$/.test(f) ||
  /^(prescript|postscript)-[0-9a-f]+\.js$/.test(f) ||
  /^static\/resource-[a-z]+-[0-9a-f]+\.(js|css)$/.test(f) ||
  /^static\/scripts\/script-\d+-[0-9a-f]+\.js$/.test(f) ||
  /^static\/data\/[^/]+\.json$/.test(f) ||
  f === "static/contentIndex.json" ||
  f === "static/katex/katex.min.css" ||
  f === "static/katex/copy-tex.min.js" ||
  /^static\/katex\/fonts\/.+\.woff2$/.test(f) ||
  /^static\/pwa\/.+\.png$/.test(f) ||
  f === "static/icon.png" ||
  f === "favicon.ico"
const core = ["./", "offline.html", "manifest.webmanifest", ...all.filter(isCore).sort()]

// 版本号：核心资源与页面清单的内容摘要，任一变化都会让浏览器安装新版 Service Worker
const hash = createHash("sha256")
for (const f of all.filter(isCore).sort()) hash.update(f).update(await readFile(path.join(out, f)))
hash.update(pages.join("\n"))
hash.update(await readFile(path.join(out, "index.html")))
const version = hash.digest("hex").slice(0, 10)

// ---------- 3. manifest ----------
const manifest = {
  name: APP_NAME,
  short_name: APP_NAME,
  description: "数字 IC 验证学习笔记与刷题：SystemVerilog、UVM、SVA、形式验证、CDC。",
  lang: "zh-CN",
  id: "./",
  start_url: "./",
  scope: "./",
  display: "standalone",
  background_color: "#faf8f8",
  theme_color: "#faf8f8",
  icons: [
    { src: "static/pwa/icon-192.png", sizes: "192x192", type: "image/png" },
    { src: "static/pwa/icon-512.png", sizes: "512x512", type: "image/png" },
    {
      src: "static/pwa/maskable-512.png",
      sizes: "512x512",
      type: "image/png",
      purpose: "maskable",
    },
  ],
  shortcuts: [
    { name: "SV 刷题", url: "学习笔记/systemverilog/自测题库/" },
    { name: "UVM 刷题", url: "学习笔记/uvm/自测题库/" },
  ],
}
await writeFile(path.join(out, "manifest.webmanifest"), JSON.stringify(manifest, null, 2))

// ---------- 4. 离线提示页 ----------
await writeFile(
  path.join(out, "offline.html"),
  `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>当前离线 · ${APP_NAME}</title><link rel="manifest" href="manifest.webmanifest">
<style>
:root{color-scheme:light dark;--bg:#faf8f8;--fg:#2b2b2b;--muted:#8b8b8b;--accent:#284b63}
@media (prefers-color-scheme:dark){:root{--bg:#161618;--fg:#ebebec;--muted:#9a9a9a;--accent:#7b97aa}}
body{margin:0;min-height:100vh;display:grid;place-items:center;background:var(--bg);color:var(--fg);font-family:system-ui,-apple-system,"PingFang SC","Noto Sans SC",sans-serif}
main{max-width:26rem;padding:2rem;text-align:center;line-height:1.7}h1{font-size:1.3rem}p{color:var(--muted)}
a{display:inline-block;margin:.3rem;padding:.5rem 1rem;border:1px solid var(--accent);border-radius:8px;color:var(--accent);text-decoration:none}
</style></head><body><main><h1>当前处于离线状态</h1>
<p>这个页面还没有保存到本机。联网后再打开一次，或在「ICer · 安装与离线」页面下载全部内容，之后就能离线阅读。</p>
<a href="./">回到首页</a><a href="学习笔记/systemverilog/自测题库/">SV 刷题</a><a href="学习笔记/uvm/自测题库/">UVM 刷题</a>
</main></body></html>
`,
)

// ---------- 5. 页面清单 JSON ----------
await writeFile(path.join(out, "static", "pwa", "pages.json"), JSON.stringify({ version, pages }))

// ---------- 6. Service Worker ----------
const sw = `// ICer Service Worker（由 scripts/build-pwa.mjs 生成，请勿手改）
const VERSION = ${JSON.stringify(version)}
const CORE = "icer-core-" + VERSION
const PAGES = "icer-pages-v1"
const RUNTIME = "icer-runtime-v1"
const CDN_HOSTS = ["cdnjs.cloudflare.com", "cdn.jsdelivr.net"]
const CORE_FILES = ${JSON.stringify(core)}
const ROOT = new URL("./", self.location).href

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CORE).then((cache) => cache.addAll(CORE_FILES.map((f) => new URL(f, ROOT).href))),
  )
  self.skipWaiting()
})

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys())
        if (key.startsWith("icer-core-") && key !== CORE) await caches.delete(key)
      await self.clients.claim()
    })(),
  )
})

const isPage = (req, url) =>
  req.mode === "navigate" ||
  (req.headers.get("accept") || "").includes("text/html") ||
  url.pathname.endsWith("/") ||
  !/\\.[a-z0-9]+$/i.test(url.pathname)

async function fromCaches(req) {
  return (
    (await caches.match(req, { ignoreSearch: true })) ||
    (await caches.match(req.url.replace(/\\/$/, "") + "/", { ignoreSearch: true }))
  )
}

// 页面和题库数据：联网优先（保证内容最新），失败时用本机缓存；页面再失败给离线页
async function networkFirst(req, cacheName) {
  try {
    const res = await fetch(req)
    if (res.ok && res.type === "basic") {
      const copy = res.clone()
      caches.open(cacheName).then((c) => c.put(req.url.split("#")[0], copy))
    }
    return res
  } catch {
    const cached = await fromCaches(req)
    if (cached) return cached
    if (req.mode === "navigate") return caches.match(new URL("offline.html", ROOT).href)
    return Response.error()
  }
}

// 静态资源：缓存优先，后台更新
async function handleAsset(req, cacheName) {
  const cached = await caches.match(req, { ignoreSearch: true })
  const network = fetch(req)
    .then((res) => {
      if (res.ok || res.type === "opaque") {
        const copy = res.clone()
        caches.open(cacheName).then((c) => c.put(req, copy))
      }
      return res
    })
    .catch(() => cached || Response.error())
  return cached || network
}

self.addEventListener("fetch", (event) => {
  const req = event.request
  if (req.method !== "GET") return
  const url = new URL(req.url)
  if (url.origin === self.location.origin) {
    if (!url.href.startsWith(ROOT)) return
    if (url.pathname.endsWith("/sw.js")) return
    if (isPage(req, url)) event.respondWith(networkFirst(req, PAGES))
    else if (/\\/static\\/(data\\/[^/]+|pwa\\/pages|contentIndex)\\.json$/.test(url.pathname))
      event.respondWith(networkFirst(req, RUNTIME))
    else event.respondWith(handleAsset(req, RUNTIME))
  } else if (CDN_HOSTS.includes(url.hostname)) {
    // 知识图谱、Mermaid 等外部库：第一次联网使用后缓存，之后离线可用
    event.respondWith(handleAsset(req, RUNTIME))
  }
})

self.addEventListener("message", (event) => {
  if (event.data === "icer:version") event.source?.postMessage({ type: "icer:version", version: VERSION })
})
`
await writeFile(path.join(out, "sw.js"), sw)

console.log(`PWA: ${APP_NAME} v${version} · ${core.length} core files · ${pages.length} pages`)
