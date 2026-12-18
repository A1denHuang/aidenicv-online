// DVのNotes · SV 自测刷题模块
// 数据：/static/data/sv-questions.json（由 scripts/build-quiz-data.mjs 从题库章节页生成）
// 挂载：任意页面中的 <div id="dv-quiz-app"></div>
// 兼容 Quartz SPA：每次 "nav" 重新挂载，键盘监听通过 window.addCleanup 在切页时移除。

type Question = {
  id: string
  code: string
  chapter: number
  category: string
  difficulty: "基础" | "进阶" | "面试高频"
  type: "open"
  kind: string
  source: string
  pair: string | null
  title: string
  question: string
  points: string[]
  answer: string
  relatedNote: string
  relatedNoteTitle: string
  sourcePage: string
}
type Record_ = { status: "mastered" | "wrong"; wrongCount: number; updatedAt: number }
type Progress = Record<string, Record_>

const STORAGE_KEY = "dv_notes_quiz_progress_v1"
const LEGACY_KEY = "dv-practice-v1"
const DRAFT_KEY = "dv_notes_quiz_drafts_v1"

let dataPromise: Promise<Question[]> | null = null

function siteRoot(): URL {
  const slug = document.body.dataset.slug || ""
  const depth = slug.split("/").length - 1
  return new URL(depth > 0 ? "../".repeat(depth) : "./", location.href)
}

function loadData(): Promise<Question[]> {
  if (!dataPromise) {
    const url = new URL("static/data/sv-questions.json", siteRoot())
    dataPromise = fetch(url).then((r) => {
      if (!r.ok) throw new Error(String(r.status))
      return r.json()
    })
    dataPromise.catch(() => (dataPromise = null))
  }
  return dataPromise
}

function readJSON<T>(storage: Storage, key: string, fallback: T): T {
  try {
    const v = JSON.parse(storage.getItem(key) || "null")
    return v && typeof v === "object" ? v : fallback
  } catch {
    return fallback
  }
}
function writeJSON(storage: Storage, key: string, value: unknown): boolean {
  try {
    storage.setItem(key, JSON.stringify(value))
    return true
  } catch {
    return false
  }
}

function loadProgress(data: Question[]): Progress {
  const current = readJSON<Progress | null>(localStorage, STORAGE_KEY, null)
  if (current) return current
  // 一次性迁移旧版进度（{ Q12: "ok" | "wrong" }）
  const legacy = readJSON<Record<string, string>>(localStorage, LEGACY_KEY, {})
  const progress: Progress = {}
  for (const q of data) {
    const v = legacy[q.code]
    if (v === "ok") progress[q.id] = { status: "mastered", wrongCount: 0, updatedAt: Date.now() }
    if (v === "wrong") progress[q.id] = { status: "wrong", wrongCount: 1, updatedAt: Date.now() }
  }
  writeJSON(localStorage, STORAGE_KEY, progress)
  return progress
}

const esc = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!,
  )

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

function mount(root: HTMLElement, data: Question[]) {
  const base = siteRoot()
  let progress = loadProgress(data)
  const drafts = readJSON<Record<string, string>>(sessionStorage, DRAFT_KEY, {})

  const chapters = [...new Map(data.map((q) => [q.chapter, q.category])).entries()].sort(
    (a, b) => a[0] - b[0],
  )

  root.innerHTML = `
  <div class="dvq">
    <section class="dvq-stats" aria-label="做题统计">
      <div class="dvq-stat"><span class="dvq-num" data-stat="total"></span><span>总题数</span></div>
      <div class="dvq-stat"><span class="dvq-num" data-stat="done"></span><span>已做</span></div>
      <div class="dvq-stat dvq-stat-wrong"><span class="dvq-num" data-stat="wrong"></span><span>错题</span></div>
      <div class="dvq-stat"><span class="dvq-num" data-stat="rate"></span><span>掌握率</span></div>
      <button type="button" class="dvq-reset" data-act="reset">重置进度</button>
    </section>
    <section class="dvq-filters" aria-label="筛选">
      <label>章节<select data-filter="chapter"><option value="all">全部章节</option>${chapters
        .map(([n, c]) => `<option value="${n}">第 ${n} 章 · ${esc(c)}</option>`)
        .join("")}</select></label>
      <label>难度<select data-filter="difficulty">
        <option value="all">全部难度</option><option>基础</option><option>进阶</option><option>面试高频</option>
      </select></label>
      <label>状态<select data-filter="status">
        <option value="all">全部状态</option><option value="todo">只看未做</option>
        <option value="wrong">仅刷错题</option><option value="mastered">已掌握</option>
      </select></label>
      <label>模式<select data-filter="mode">
        <option value="practice">练习模式</option><option value="mock">模拟自测</option>
      </select></label>
      <label class="dvq-check"><input type="checkbox" data-filter="shuffle" /> 随机顺序</label>
    </section>
    <div class="dvq-banner" data-el="banner" hidden></div>
    <article class="dvq-card" data-el="card" aria-live="polite"></article>
    <nav class="dvq-actions" aria-label="切题">
      <button type="button" data-act="prev">← 上一题</button>
      <span class="dvq-hint" data-el="hint"></span>
      <span class="dvq-right">
        <button type="button" class="dvq-primary" data-act="submit" hidden>交卷并查看答案</button>
        <button type="button" data-act="next">下一题 →</button>
      </span>
    </nav>
  </div>`

  const $ = <T extends HTMLElement>(sel: string) => root.querySelector<T>(sel)!
  const sel = (name: string) => $<HTMLSelectElement>(`[data-filter="${name}"]`)
  const card = $<HTMLElement>('[data-el="card"]')
  const banner = $<HTMLElement>('[data-el="banner"]')
  const hint = $<HTMLElement>('[data-el="hint"]')

  let list: Question[] = []
  let index = 0
  const revealed = new Set<string>()
  let submitted = false

  const mode = () => sel("mode").value as "practice" | "mock"

  function save() {
    if (!writeJSON(localStorage, STORAGE_KEY, progress)) {
      banner.hidden = false
      banner.textContent = "浏览器无法保存进度（可能处于无痕模式），本次仍可正常练习。"
    }
  }

  function applyFilters(keepPosition = false) {
    const ch = sel("chapter").value,
      df = sel("difficulty").value,
      st = sel("status").value
    const currentId = list[index]?.id
    list = data.filter((q) => {
      if (ch !== "all" && String(q.chapter) !== ch) return false
      if (df !== "all" && q.difficulty !== df) return false
      const s = progress[q.id]?.status
      if (st === "todo" && s) return false
      if (st === "wrong" && s !== "wrong") return false
      if (st === "mastered" && s !== "mastered") return false
      return true
    })
    if ($<HTMLInputElement>('[data-filter="shuffle"]').checked) list = shuffle(list)
    index = keepPosition
      ? Math.max(
          0,
          list.findIndex((q) => q.id === currentId),
        )
      : 0
    if (!keepPosition && st === "all" && mode() === "practice") {
      const firstTodo = list.findIndex((q) => !progress[q.id])
      if (firstTodo > 0) index = firstTodo
    }
    revealed.clear()
    submitted = false
    render()
  }

  function renderStats() {
    const ids = new Set(data.map((q) => q.id))
    const recs = Object.entries(progress).filter(([id]) => ids.has(id))
    const done = recs.length
    const wrong = recs.filter(([, r]) => r.status === "wrong").length
    const mastered = done - wrong
    const set = (k: string, v: string) => ($(`[data-stat="${k}"]`).textContent = v)
    set("total", String(data.length))
    set("done", String(done))
    set("wrong", String(wrong))
    set("rate", done ? `${Math.round((mastered / done) * 100)}%` : "—")
  }

  function fixLinks(scope: HTMLElement) {
    scope.querySelectorAll<HTMLAnchorElement>("a[data-quiz-root]").forEach((a) => {
      a.href = new URL(a.getAttribute("href") || "", base).href
    })
  }

  function render() {
    renderStats()
    const isMock = mode() === "mock"
    $<HTMLButtonElement>('[data-act="submit"]').hidden = !isMock || submitted || !list.length
    $<HTMLButtonElement>('[data-act="prev"]').disabled = index <= 0
    $<HTMLButtonElement>('[data-act="next"]').disabled = index >= list.length - 1
    hint.textContent =
      isMock && !submitted
        ? "快捷键：← → 切题"
        : "快捷键：空格 显示答案 · 1 已掌握 · 2 加入错题 · Enter 下一题"

    if (isMock && submitted) {
      const drafted = list.filter((q) => (drafts[q.id] || "").trim()).length
      const rated = list.filter((q) => progress[q.id]).length
      banner.hidden = false
      banner.textContent = `已交卷：本组 ${list.length} 题，写了答案 ${drafted} 题。请逐题对照参考答案自评（已自评 ${rated} 题）。`
    } else banner.hidden = true

    if (!list.length) {
      card.innerHTML = `<p class="dvq-empty">当前筛选条件下没有题目。${
        sel("status").value === "wrong" ? "错题本是空的，继续保持！" : "换个章节或状态试试。"
      }</p>`
      return
    }

    const q = list[index]
    const rec = progress[q.id]
    const open = isMock ? submitted : revealed.has(q.id)
    const statusBadge = rec
      ? rec.status === "mastered"
        ? `<span class="dvq-badge dvq-ok">已掌握</span>`
        : `<span class="dvq-badge dvq-bad">错题 ×${rec.wrongCount}</span>`
      : ""

    card.innerHTML = `
      <header class="dvq-meta">
        <span class="dvq-progress">${index + 1} / ${list.length}</span>
        <span class="dvq-badge">第 ${q.chapter} 章 · ${esc(q.category)}</span>
        <span class="dvq-badge dvq-diff" data-level="${esc(q.difficulty)}">${esc(q.difficulty)}</span>
        <span class="dvq-badge dvq-muted">${esc(q.source)} · ${esc(q.code)} · ${esc(q.kind)}</span>
        ${statusBadge}
      </header>
      <h3 class="dvq-title">${esc(q.title)}</h3>
      <div class="dvq-body">${q.question}</div>
      ${
        q.points.length
          ? `<details class="dvq-points"><summary>考点提示</summary><ul>${q.points
              .map((p) => `<li>${p}</li>`)
              .join("")}</ul></details>`
          : ""
      }
      <textarea class="dvq-draft" rows="4" placeholder="先写下自己的答案（只保存在当前标签页，不会上传）" aria-label="我的答案">${esc(
        drafts[q.id] || "",
      )}</textarea>
      ${
        open
          ? `<section class="dvq-answer">
              <div class="dvq-answer-head">参考答案</div>
              <div class="dvq-answer-body">${q.answer}</div>
              <div class="dvq-rate">
                <span>对照后自评：</span>
                <button type="button" class="dvq-btn-ok${rec?.status === "mastered" ? " is-active" : ""}" data-act="mastered">✓ 已掌握 <kbd>1</kbd></button>
                <button type="button" class="dvq-btn-bad${rec?.status === "wrong" ? " is-active" : ""}" data-act="wrong">✗ 没答好，加入错题 <kbd>2</kbd></button>
              </div>
              <div class="dvq-links">
                <a href="${esc(q.relatedNote)}" data-quiz-root>📖 查看关联笔记：${esc(q.relatedNoteTitle)} →</a>
                <a href="${esc(q.sourcePage)}" data-quiz-root>在章节页查看原题</a>
              </div>
            </section>`
          : isMock
            ? `<p class="dvq-locked">模拟自测中，交卷后统一显示参考答案。</p>`
            : `<button type="button" class="dvq-reveal" data-act="reveal">显示参考答案 <kbd>空格</kbd></button>`
      }`
    fixLinks(card)
  }

  function rate(status: "mastered" | "wrong") {
    const q = list[index]
    if (!q) return
    const prev = progress[q.id]
    progress[q.id] = {
      status,
      wrongCount:
        (prev?.wrongCount ?? 0) + (status === "wrong" && prev?.status !== "wrong" ? 1 : 0),
      updatedAt: Date.now(),
    }
    save()
    if (mode() === "practice" && index < list.length - 1) {
      index++
      render()
    } else render()
  }

  function go(delta: number) {
    const next = index + delta
    if (next < 0 || next >= list.length) return
    index = next
    render()
    card.scrollIntoView({ block: "nearest", behavior: "smooth" })
  }

  function reveal() {
    const q = list[index]
    if (!q || mode() === "mock") return
    revealed.add(q.id)
    render()
  }

  root.addEventListener("click", (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLElement>("[data-act]")
    if (!btn || !root.contains(btn)) return
    switch (btn.dataset.act) {
      case "prev":
        return go(-1)
      case "next":
        return go(1)
      case "reveal":
        return reveal()
      case "mastered":
        return rate("mastered")
      case "wrong":
        return rate("wrong")
      case "submit":
        submitted = true
        return render()
      case "reset":
        if (confirm("确定清空全部做题进度和错题记录吗？此操作无法撤销。")) {
          progress = {}
          save()
          applyFilters()
        }
    }
  })

  root.addEventListener("change", (e) => {
    if ((e.target as HTMLElement).matches("[data-filter]")) applyFilters()
  })

  root.addEventListener("input", (e) => {
    const t = e.target as HTMLElement
    if (!t.matches(".dvq-draft")) return
    const q = list[index]
    if (!q) return
    drafts[q.id] = (t as HTMLTextAreaElement).value
    writeJSON(sessionStorage, DRAFT_KEY, drafts)
  })

  const onKey = (e: KeyboardEvent) => {
    if (!root.isConnected || e.ctrlKey || e.metaKey || e.altKey) return
    const t = e.target as HTMLElement
    if (t && (["INPUT", "SELECT", "TEXTAREA"].includes(t.tagName) || t.isContentEditable)) return
    const q = list[index]
    if (!q) return
    const open = mode() === "mock" ? submitted : revealed.has(q.id)
    if (e.key === "ArrowRight" || e.key === "Enter") {
      if (e.key === "Enter" && t.tagName === "BUTTON") return
      e.preventDefault()
      go(1)
    } else if (e.key === "ArrowLeft") {
      e.preventDefault()
      go(-1)
    } else if (e.key === " " && !open && mode() === "practice") {
      if (t.tagName === "BUTTON" || t.tagName === "SUMMARY" || t.tagName === "A") return
      e.preventDefault()
      reveal()
    } else if (open && e.key === "1") rate("mastered")
    else if (open && e.key === "2") rate("wrong")
  }
  document.addEventListener("keydown", onKey)
  window.addCleanup?.(() => document.removeEventListener("keydown", onKey))

  applyFilters()
}

document.addEventListener("nav", () => {
  const root = document.getElementById("dv-quiz-app")
  if (!root || root.dataset.mounted === "true") return
  root.dataset.mounted = "true"
  loadData()
    .then((data) => {
      if (!root.isConnected) return
      if (!Array.isArray(data) || !data.length) throw new Error("empty")
      mount(root, data)
    })
    .catch(() => {
      if (!root.isConnected) return
      root.dataset.mounted = "false"
      root.innerHTML =
        '<p class="dvq-empty">题库加载失败，请刷新重试；也可以使用下方的章节链接，在章节页展开答案自测。</p>'
    })
})
