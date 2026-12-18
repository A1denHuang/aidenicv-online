// ICer PWA 客户端：注册 Service Worker、安装提示、离线下载面板、更新与离线提示。
// 离线面板挂载点：<div id="icer-offline"></div>（见 content/ICer.md）

const PAGES_CACHE = "icer-pages-v1"
const RUNTIME_CACHE = "icer-runtime-v1"
const DISMISS_KEY = "icer_install_dismissed_at"
const SHOWN_KEY = "icer_install_shown"

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>
}

let deferredPrompt: BeforeInstallPromptEvent | null = null

function icerRoot(): URL {
  const slug = document.body.dataset.slug || ""
  const depth = slug.split("/").length - 1
  return new URL(depth > 0 ? "../".repeat(depth) : "./", location.href)
}

const isStandalone = () =>
  window.matchMedia("(display-mode: standalone)").matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true

const isIOS = () =>
  /iphone|ipad|ipod/i.test(navigator.userAgent) ||
  (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)

function lsGet(key: string) {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}
function lsSet(key: string, v: string) {
  try {
    localStorage.setItem(key, v)
  } catch {}
}

function toast(message: string, ms = 4000) {
  document.querySelector(".icer-toast")?.remove()
  const el = document.createElement("div")
  el.className = "icer-toast"
  el.setAttribute("role", "status")
  el.textContent = message
  document.body.append(el)
  setTimeout(() => el.remove(), ms)
}

// ---------- Service Worker ----------
const swSupported =
  "serviceWorker" in navigator &&
  (location.protocol === "https:" || ["localhost", "127.0.0.1"].includes(location.hostname))

if (swSupported) {
  const root = icerRoot()
  const hadController = !!navigator.serviceWorker.controller
  navigator.serviceWorker.register(new URL("sw.js", root), { scope: root.pathname }).catch(() => {})
  let notified = false
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (hadController && !notified) {
      notified = true
      toast("ICer 已更新到最新版本，刷新后可看到全部新内容。", 6000)
    }
  })
}

window.addEventListener("offline", () => toast("当前离线，正在使用本机保存的内容。"))
window.addEventListener("online", () => toast("已恢复联网。", 2500))

// ---------- 安装提示 ----------
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault()
  deferredPrompt = e as BeforeInstallPromptEvent
  maybeShowInstallBanner()
  renderOfflinePanel()
})
window.addEventListener("appinstalled", () => {
  deferredPrompt = null
  document.querySelector(".icer-install")?.remove()
  toast("ICer 已安装。")
})

async function promptInstall() {
  if (!deferredPrompt) return
  await deferredPrompt.prompt()
  await deferredPrompt.userChoice.catch(() => null)
  deferredPrompt = null
  document.querySelector(".icer-install")?.remove()
  renderOfflinePanel()
}

function dismissedRecently() {
  const t = Number(lsGet(DISMISS_KEY) || 0)
  return Date.now() - t < 30 * 24 * 3600 * 1000
}

function maybeShowInstallBanner() {
  if (isStandalone() || dismissedRecently() || document.querySelector(".icer-install")) return
  try {
    if (sessionStorage.getItem(SHOWN_KEY)) return
  } catch {}
  const ios = isIOS()
  if (!ios && !deferredPrompt) return
  try {
    sessionStorage.setItem(SHOWN_KEY, "1")
  } catch {}

  const bar = document.createElement("div")
  bar.className = "icer-install"
  bar.setAttribute("role", "dialog")
  bar.setAttribute("aria-label", "安装 ICer")
  bar.innerHTML = ios
    ? `<div class="icer-install-text"><strong>把 ICer 添加到主屏幕</strong>
       <span>在 Safari 中点「分享」按钮（方框加向上箭头），再选「添加到主屏幕」。装好后可以离线刷题和看笔记。</span></div>
       <button type="button" data-icer="close" aria-label="关闭">×</button>`
    : `<div class="icer-install-text"><strong>安装 ICer 应用</strong>
       <span>像 App 一样从桌面打开，离线也能刷题和看笔记。</span></div>
       <button type="button" class="icer-primary" data-icer="install">安装</button>
       <button type="button" data-icer="close" aria-label="关闭">×</button>`
  bar.addEventListener("click", (e) => {
    const act = (e.target as HTMLElement).closest<HTMLElement>("[data-icer]")?.dataset.icer
    if (act === "close") {
      lsSet(DISMISS_KEY, String(Date.now()))
      bar.remove()
    } else if (act === "install") promptInstall()
  })
  document.body.append(bar)
}

// ---------- 离线下载面板 ----------
let downloading = false

async function cachedPageCount(pages: string[], root: URL): Promise<number> {
  if (!("caches" in window)) return 0
  const cache = await caches.open(PAGES_CACHE)
  const keys = new Set((await cache.keys()).map((r) => r.url))
  return pages.filter((p) => keys.has(new URL(p, root).href)).length
}

function fmtBytes(n?: number) {
  if (!n) return "—"
  return n > 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.round(n / 1024)} KB`
}

async function loadPageList(root: URL): Promise<string[]> {
  const res = await fetch(new URL("static/pwa/pages.json", root), { cache: "no-cache" })
  if (!res.ok) throw new Error(String(res.status))
  return (await res.json()).pages as string[]
}

async function downloadAll(panel: HTMLElement) {
  if (downloading) return
  downloading = true
  const root = icerRoot()
  const status = panel.querySelector<HTMLElement>("[data-icer-el=progress]")!
  const bar = panel.querySelector<HTMLProgressElement>("progress")!
  try {
    const pages = await loadPageList(root)
    const cache = await caches.open(PAGES_CACHE)
    let done = 0,
      failed = 0
    bar.max = pages.length
    bar.hidden = false
    const queue = [...pages]
    const worker = async () => {
      while (queue.length) {
        const p = queue.shift()!
        const url = new URL(p, root).href
        try {
          const res = await fetch(url, { cache: "no-cache", headers: { accept: "text/html" } })
          if (res.ok) await cache.put(url, res)
          else failed++
        } catch {
          failed++
        }
        done++
        bar.value = done
        status.textContent = `正在下载 ${done} / ${pages.length} 页…`
      }
    }
    await Promise.all([worker(), worker(), worker(), worker()])
    status.textContent = failed
      ? `下载完成，${failed} 页失败（可稍后重试）。`
      : `全部 ${pages.length} 页已保存到本机，可以离线阅读。`
  } catch {
    status.textContent = "下载失败，请确认已联网后重试。"
  } finally {
    downloading = false
    bar.hidden = true
    renderOfflinePanel(false)
  }
}

async function clearOffline(panel: HTMLElement) {
  if (!confirm("清除本机保存的离线笔记？做题进度不受影响。")) return
  await caches.delete(PAGES_CACHE)
  await caches.delete(RUNTIME_CACHE)
  panel.querySelector<HTMLElement>("[data-icer-el=progress]")!.textContent = "已清除离线笔记。"
  renderOfflinePanel(false)
}

async function renderOfflinePanel(resetProgress = true) {
  const panel = document.getElementById("icer-offline")
  if (!panel) return
  if (!panel.dataset.ready) {
    panel.dataset.ready = "1"
    panel.innerHTML = `
      <div class="icer-panel">
        <dl class="icer-facts">
          <div><dt>当前打开方式</dt><dd data-icer-el="mode">—</dd></div>
          <div><dt>离线功能</dt><dd data-icer-el="sw">—</dd></div>
          <div><dt>已保存笔记</dt><dd data-icer-el="pages">—</dd></div>
          <div><dt>本机占用</dt><dd data-icer-el="usage">—</dd></div>
        </dl>
        <div class="icer-actions">
          <button type="button" class="icer-primary" data-icer="download">下载全部内容供离线阅读</button>
          <button type="button" data-icer="install" hidden>安装 ICer</button>
          <button type="button" data-icer="clear">清除离线笔记</button>
        </div>
        <progress hidden value="0" max="1"></progress>
        <p class="icer-progress" data-icer-el="progress" role="status"></p>
      </div>`
    panel.addEventListener("click", (e) => {
      const act = (e.target as HTMLElement).closest<HTMLElement>("[data-icer]")?.dataset.icer
      if (act === "download") downloadAll(panel)
      else if (act === "clear") clearOffline(panel)
      else if (act === "install") promptInstall()
    })
  }
  const set = (k: string, v: string) => {
    const el = panel.querySelector<HTMLElement>(`[data-icer-el=${k}]`)
    if (el) el.textContent = v
  }
  if (resetProgress && !downloading) set("progress", "")
  set("mode", isStandalone() ? "已作为 ICer 应用打开" : "浏览器网页")
  panel.querySelector<HTMLElement>("[data-icer=install]")!.hidden = !deferredPrompt
  const dl = panel.querySelector<HTMLButtonElement>("[data-icer=download]")!
  if (!swSupported || !("caches" in window)) {
    set("sw", "当前浏览器不支持")
    dl.disabled = true
    return
  }
  const reg = await navigator.serviceWorker.getRegistration(icerRoot().pathname).catch(() => null)
  set("sw", reg?.active ? "已启用（题库与已读页面可离线使用）" : "正在启用…")
  dl.disabled = downloading
  try {
    const pages = await loadPageList(icerRoot())
    const n = await cachedPageCount(pages, icerRoot())
    set("pages", `${n} / ${pages.length} 页`)
  } catch {
    set("pages", "—")
  }
  const est = await navigator.storage?.estimate?.().catch(() => undefined)
  set("usage", fmtBytes(est?.usage))
}

document.addEventListener("nav", () => {
  maybeShowInstallBanner()
  renderOfflinePanel()
})
