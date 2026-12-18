// DVのNotes · 自测刷题模块（问答题 + 单选题）
// 数据：static/data/<bank>-questions.json（由 scripts/build-quiz-data.mjs 生成）
// 挂载：<div id="dv-quiz-app" data-bank="sv"></div>（data-bank 省略时为 sv）
// 兼容 Quartz SPA：每次 "nav" 重新挂载，键盘监听通过 window.addCleanup 在切页时移除。

type Base = {
  id: string
  chapter: number
  chapterLabel: string
  category: string
  difficulty: "基础" | "进阶" | "面试高频"
  kind: string
  source: string
  relatedNote: string
  relatedNoteTitle: string
}
type OpenQ = Base & {
  type: "open"
  code: string
  title: string
  question: string
  points: string[]
  answer: string
  sourcePage: string
}
type ChoiceQ = Base & {
  type: "single_choice"
  knowledgePoint: string
  question: string
  code: string | null
  options: string[]
  answer: number
  explanation: string
  optionNotes: string[]
}
type Question = OpenQ | ChoiceQ
type Rec = {
  status: "mastered" | "wrong"
  wrongCount: number
  lastChoice?: number
  updatedAt: number
}
type Progress = Record<string, Rec>

const STORAGE_KEY = "dv_notes_quiz_progress_v1"
const LEGACY_KEY = "dv-practice-v1"
const DRAFT_KEY = "dv_notes_quiz_drafts_v1"
const LETTERS = "ABCDEFGH"

const dataCache = new Map<string, Promise<Question[]>>()

function siteRoot(): URL {
  const slug = document.body.dataset.slug || ""
  const depth = slug.split("/").length - 1
  return new URL(depth > 0 ? "../".repeat(depth) : "./", location.href)
}

function loadData(bank: string): Promise<Question[]> {
  let p = dataCache.get(bank)
  if (!p) {
    const url = new URL(`static/data/${bank}-questions.json`, siteRoot())
    p = fetch(url).then((r) => {
      if (!r.ok) throw new Error(String(r.status))
      return r.json()
    })
    p.catch(() => dataCache.delete(bank))
    dataCache.set(bank, p)
  }
  return p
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
  // 一次性迁移旧版进度（{ Q12: "ok" | "wrong" }，仅 SV 问答题）
  const legacy = readJSON<Record<string, string>>(localStorage, LEGACY_KEY, {})
  const progress: Progress = {}
  for (const q of data) {
    if (q.type !== "open" || !q.id.startsWith("sv-")) continue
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

// 选项和题干里的 `code` 渲染为行内代码
const inline = (s: string) => esc(s).replace(/`([^`]+)`/g, "<code>$1</code>")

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
  const hasChoice = data.some((q) => q.type === "single_choice")
  const hasOpen = data.some((q) => q.type === "open")

  const chapters = [...new Map(data.map((q) => [q.chapter, q.chapterLabel])).entries()].sort(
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
    <details class="dvq-sync">
      <summary>备份 / 迁移做题进度</summary>
      <p>把已掌握和错题记录导出成文件或一段文本，再在另一个浏览器、手机或 ICer 应用里导入。导入会与本机记录合并，同一道题保留较新的那条。</p>
      <div class="dvq-sync-actions">
        <button type="button" data-act="backup-file">导出为文件</button>
        <button type="button" data-act="backup-copy">复制到剪贴板</button>
        <button type="button" data-act="restore-file">从文件导入</button>
        <input type="file" accept="application/json,.json,.txt" data-el="import-input" hidden />
      </div>
      <textarea class="dvq-sync-text" rows="3" placeholder="或者把导出的文本粘贴到这里" aria-label="粘贴进度文本"></textarea>
      <div class="dvq-sync-actions"><button type="button" data-act="restore-text">导入粘贴的文本</button></div>
      <p class="dvq-sync-status" data-el="sync-status" role="status"></p>
    </details>
    <section class="dvq-filters" aria-label="筛选">
      <label>章节<select data-filter="chapter"><option value="all">全部章节</option>${chapters
        .map(([n, label]) => `<option value="${n}">${esc(label)}</option>`)
        .join("")}</select></label>
      ${
        hasChoice && hasOpen
          ? `<label>题型<select data-filter="type">
        <option value="all">全部题型</option><option value="single_choice">选择题</option><option value="open">问答题</option>
      </select></label>`
          : ""
      }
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
        <button type="button" class="dvq-primary" data-act="submit" hidden>交卷并查看解析</button>
        <button type="button" data-act="next">下一题 →</button>
      </span>
    </nav>
  </div>`

  const $ = <T extends HTMLElement>(sel: string) => root.querySelector<T>(sel)!
  const val = (name: string) =>
    root.querySelector<HTMLSelectElement>(`[data-filter="${name}"]`)?.value ?? "all"
  const card = $<HTMLElement>('[data-el="card"]')
  const banner = $<HTMLElement>('[data-el="banner"]')
  const hint = $<HTMLElement>('[data-el="hint"]')

  let list: Question[] = []
  let index = 0
  const revealed = new Set<string>() // 问答题：练习模式下已展开答案
  const choices = new Map<string, number>() // 选择题：本轮选中的原始选项下标
  const optionOrder = new Map<string, number[]>() // 选择题：本轮的选项显示顺序
  let submitted = false

  const mode = () => val("mode") as "practice" | "mock"

  // ---------- 进度导出 / 导入 ----------
  const syncStatus = (msg: string) => ($('[data-el="sync-status"]').textContent = msg)

  function buildBackup() {
    // 导出本机全部题库的进度（SV、UVM 共用同一份记录）
    const all = readJSON<Progress>(localStorage, STORAGE_KEY, progress)
    return JSON.stringify({
      app: "ICer",
      kind: "quiz-progress",
      version: 1,
      savedAt: new Date().toISOString(),
      progress: all,
    })
  }

  function restoreBackup(raw: string) {
    let incoming: Progress
    try {
      const obj = JSON.parse(raw.trim())
      incoming = obj && obj.kind === "quiz-progress" ? obj.progress : obj
      if (!incoming || typeof incoming !== "object" || Array.isArray(incoming)) throw new Error()
    } catch {
      syncStatus("无法识别这段内容，请确认是从 ICer 导出的进度。")
      return
    }
    const local = readJSON<Progress>(localStorage, STORAGE_KEY, {})
    let added = 0,
      updated = 0
    for (const [id, rec] of Object.entries(incoming)) {
      if (!rec || (rec.status !== "mastered" && rec.status !== "wrong")) continue
      const clean: Rec = {
        status: rec.status,
        wrongCount: Math.max(0, Number(rec.wrongCount) || 0),
        updatedAt: Number(rec.updatedAt) || 0,
        ...(typeof rec.lastChoice === "number" ? { lastChoice: rec.lastChoice } : {}),
      }
      const cur = local[id]
      if (!cur) {
        local[id] = clean
        added++
      } else if (clean.updatedAt > (cur.updatedAt || 0)) {
        local[id] = { ...clean, wrongCount: Math.max(clean.wrongCount, cur.wrongCount || 0) }
        updated++
      }
    }
    progress = local
    save()
    applyFilters()
    syncStatus(`导入完成：新增 ${added} 条，更新 ${updated} 条。`)
  }

  function orderOf(q: ChoiceQ): number[] {
    let o = optionOrder.get(q.id)
    if (!o) {
      o = shuffle(q.options.map((_, i) => i))
      optionOrder.set(q.id, o)
    }
    return o
  }

  // 题目是否已进入“显示答案/解析”状态
  function isOpen(q: Question): boolean {
    if (mode() === "mock") return submitted
    return q.type === "open" ? revealed.has(q.id) : choices.has(q.id)
  }

  function save() {
    if (!writeJSON(localStorage, STORAGE_KEY, progress)) {
      banner.hidden = false
      banner.textContent = "浏览器无法保存进度（可能处于无痕模式），本次仍可正常练习。"
    }
  }

  function record(q: Question, status: "mastered" | "wrong", lastChoice?: number) {
    const prev = progress[q.id]
    progress[q.id] = {
      status,
      wrongCount:
        (prev?.wrongCount ?? 0) + (status === "wrong" && prev?.status !== "wrong" ? 1 : 0),
      updatedAt: Date.now(),
      ...(lastChoice === undefined ? {} : { lastChoice }),
    }
  }

  function applyFilters() {
    const ch = val("chapter"),
      ty = val("type"),
      df = val("difficulty"),
      st = val("status")
    list = data.filter((q) => {
      if (ch !== "all" && String(q.chapter) !== ch) return false
      if (ty !== "all" && q.type !== ty) return false
      if (df !== "all" && q.difficulty !== df) return false
      const s = progress[q.id]?.status
      if (st === "todo" && s) return false
      if (st === "wrong" && s !== "wrong") return false
      if (st === "mastered" && s !== "mastered") return false
      return true
    })
    if (root.querySelector<HTMLInputElement>('[data-filter="shuffle"]')!.checked)
      list = shuffle(list)
    index = 0
    if (st === "all" && mode() === "practice") {
      const firstTodo = list.findIndex((q) => !progress[q.id])
      if (firstTodo > 0) index = firstTodo
    }
    revealed.clear()
    choices.clear()
    optionOrder.clear()
    submitted = false
    render()
  }

  function renderStats() {
    const ids = new Set(data.map((q) => q.id))
    const recs = Object.entries(progress).filter(([id]) => ids.has(id))
    const done = recs.length
    const wrong = recs.filter(([, r]) => r.status === "wrong").length
    const set = (k: string, v: string) => ($(`[data-stat="${k}"]`).textContent = v)
    set("total", String(data.length))
    set("done", String(done))
    set("wrong", String(wrong))
    set("rate", done ? `${Math.round(((done - wrong) / done) * 100)}%` : "—")
  }

  function renderBanner() {
    if (!(mode() === "mock" && submitted)) {
      banner.hidden = true
      return
    }
    const parts: string[] = []
    const mcq = list.filter((q): q is ChoiceQ => q.type === "single_choice")
    if (mcq.length) {
      const answered = mcq.filter((q) => choices.has(q.id))
      const right = answered.filter((q) => choices.get(q.id) === q.answer).length
      parts.push(
        `选择题答对 ${right} / ${mcq.length}${
          mcq.length - answered.length ? `（${mcq.length - answered.length} 题未作答）` : ""
        }`,
      )
    }
    const open = list.filter((q) => q.type === "open")
    if (open.length) {
      const rated = open.filter((q) => progress[q.id]).length
      parts.push(`问答题 ${open.length} 道请对照参考答案自评（已自评 ${rated} 道）`)
    }
    banner.hidden = false
    banner.textContent = `已交卷：${parts.join("；")}。`
  }

  function metaHtml(q: Question, rec?: Rec) {
    const statusBadge = rec
      ? rec.status === "mastered"
        ? `<span class="dvq-badge dvq-ok">已掌握</span>`
        : `<span class="dvq-badge dvq-bad">错题 ×${rec.wrongCount}</span>`
      : ""
    const origin =
      q.type === "open"
        ? `${esc(q.source)} · ${esc(q.code)} · ${esc(q.kind)}`
        : `选择题 · ${esc(q.kind)}`
    return `<header class="dvq-meta">
        <span class="dvq-progress">${index + 1} / ${list.length}</span>
        <span class="dvq-badge">${esc(q.chapterLabel)}</span>
        <span class="dvq-badge dvq-diff" data-level="${esc(q.difficulty)}">${esc(q.difficulty)}</span>
        <span class="dvq-badge dvq-muted">${origin}</span>
        ${statusBadge}
      </header>`
  }

  const noteLink = (q: Question) =>
    `<a href="${esc(q.relatedNote)}" data-quiz-root>📖 查看关联笔记：${esc(q.relatedNoteTitle)} →</a>`

  function openHtml(q: OpenQ, rec?: Rec) {
    const open = isOpen(q)
    return `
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
              <div class="dvq-links">${noteLink(q)}<a href="${esc(q.sourcePage)}" data-quiz-root>在题库页查看原题</a></div>
            </section>`
          : mode() === "mock"
            ? `<p class="dvq-locked">模拟自测中，交卷后统一显示参考答案。</p>`
            : `<button type="button" class="dvq-reveal" data-act="reveal">显示参考答案 <kbd>空格</kbd></button>`
      }`
  }

  function choiceHtml(q: ChoiceQ) {
    const graded = isOpen(q)
    const chosen = choices.get(q.id)
    const order = orderOf(q)
    const items = order
      .map((orig, pos) => {
        const cls = ["dvq-option"]
        if (chosen === orig) cls.push("is-selected")
        if (graded && orig === q.answer) cls.push("is-correct")
        if (graded && chosen === orig && orig !== q.answer) cls.push("is-wrong")
        const note =
          graded && q.optionNotes[orig]
            ? `<span class="dvq-option-note">${inline(q.optionNotes[orig])}</span>`
            : ""
        return `<li><button type="button" class="${cls.join(" ")}" data-act="choose" data-opt="${orig}"${
          graded ? ' aria-disabled="true"' : ""
        }><span class="dvq-letter">${LETTERS[pos]}.</span><span class="dvq-option-text">${inline(
          q.options[orig],
        )}${note}</span></button></li>`
      })
      .join("")
    let verdict = ""
    if (graded) {
      const right = LETTERS[order.indexOf(q.answer)]
      verdict =
        chosen === undefined
          ? `<div class="dvq-verdict">未作答 · 正确答案是 ${right}</div>`
          : chosen === q.answer
            ? `<div class="dvq-verdict is-correct">✓ 回答正确</div>`
            : `<div class="dvq-verdict is-wrong">✗ 回答错误 · 正确答案是 ${right}</div>`
    }
    return `
      <h3 class="dvq-title">${inline(q.question)}</h3>
      ${q.code ? `<div class="dvq-body"><pre><code>${esc(q.code)}</code></pre></div>` : ""}
      <ol class="dvq-options" role="list">${items}</ol>
      ${
        graded
          ? `<section class="dvq-answer">
              ${verdict}
              <div class="dvq-answer-body"><p><strong>解析：</strong>${inline(q.explanation)}</p></div>
              <div class="dvq-links">${noteLink(q)}</div>
            </section>`
          : mode() === "mock"
            ? `<p class="dvq-locked">模拟自测中，交卷后统一判分并显示解析。</p>`
            : ""
      }`
  }

  function fixLinks(scope: HTMLElement) {
    scope.querySelectorAll<HTMLAnchorElement>("a[data-quiz-root]").forEach((a) => {
      a.href = new URL(a.getAttribute("href") || "", base).href
    })
  }

  function render() {
    renderStats()
    renderBanner()
    const isMock = mode() === "mock"
    $<HTMLButtonElement>('[data-act="submit"]').hidden = !isMock || submitted || !list.length
    $<HTMLButtonElement>('[data-act="prev"]').disabled = index <= 0
    $<HTMLButtonElement>('[data-act="next"]').disabled = index >= list.length - 1

    if (!list.length) {
      hint.textContent = ""
      card.innerHTML = `<p class="dvq-empty">当前筛选条件下没有题目。${
        val("status") === "wrong" ? "错题本是空的，继续保持！" : "换个章节或状态试试。"
      }</p>`
      return
    }
    const q = list[index]
    const open = isOpen(q)
    if (q.type === "single_choice")
      hint.textContent = open
        ? "快捷键：Enter 下一题 · ← 上一题"
        : "快捷键：1-4 选择 · Enter 下一题"
    else
      hint.textContent =
        isMock && !submitted
          ? "快捷键：← → 切题"
          : "快捷键：空格 显示答案 · 1 已掌握 · 2 加入错题 · Enter 下一题"

    card.innerHTML =
      metaHtml(q, progress[q.id]) +
      (q.type === "open" ? openHtml(q, progress[q.id]) : choiceHtml(q))
    fixLinks(card)
  }

  function rate(status: "mastered" | "wrong") {
    const q = list[index]
    if (!q || q.type !== "open" || !isOpen(q)) return
    record(q, status)
    save()
    if (mode() === "practice" && index < list.length - 1) index++
    render()
  }

  function choose(orig: number) {
    const q = list[index]
    if (!q || q.type !== "single_choice" || isOpen(q)) return
    if (!(orig >= 0 && orig < q.options.length)) return
    choices.set(q.id, orig)
    if (mode() === "practice") {
      record(q, orig === q.answer ? "mastered" : "wrong", orig)
      save()
    }
    render()
  }

  function submit() {
    submitted = true
    for (const q of list) {
      if (q.type !== "single_choice" || !choices.has(q.id)) continue
      const c = choices.get(q.id)!
      record(q, c === q.answer ? "mastered" : "wrong", c)
    }
    save()
    render()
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
    if (!q || q.type !== "open" || mode() === "mock") return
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
      case "choose":
        return choose(Number(btn.dataset.opt))
      case "submit":
        return submit()
      case "backup-file": {
        const blob = new Blob([buildBackup()], { type: "application/json" })
        const a = document.createElement("a")
        a.href = URL.createObjectURL(blob)
        a.dataset.routerIgnore = "" // 不让 Quartz SPA 路由拦截 blob 链接
        a.download = `ICer-进度-${new Date().toISOString().slice(0, 10)}.json`
        document.body.append(a)
        a.click()
        a.remove()
        setTimeout(() => URL.revokeObjectURL(a.href), 1000)
        return syncStatus("已导出进度文件。")
      }
      case "backup-copy":
        return void navigator.clipboard
          ?.writeText(buildBackup())
          .then(() => syncStatus("已复制到剪贴板，可以粘贴到另一台设备的导入框里。"))
          .catch(() => {
            const ta = root.querySelector<HTMLTextAreaElement>(".dvq-sync-text")!
            ta.value = buildBackup()
            ta.select()
            syncStatus("无法自动复制，已把内容放进下面的文本框，请手动复制。")
          })
      case "restore-file":
        return $<HTMLInputElement>('[data-el="import-input"]').click()
      case "restore-text":
        return restoreBackup(root.querySelector<HTMLTextAreaElement>(".dvq-sync-text")!.value)
      case "reset":
        if (confirm("确定清空本题库的做题进度和错题记录吗？此操作无法撤销。")) {
          for (const q of data) delete progress[q.id]
          save()
          applyFilters()
        }
    }
  })

  root.addEventListener("change", (e) => {
    const t = e.target as HTMLElement
    if (t.matches("[data-filter]")) applyFilters()
    if (t.matches('[data-el="import-input"]')) {
      const input = t as HTMLInputElement
      const file = input.files?.[0]
      if (file) file.text().then(restoreBackup)
      input.value = ""
    }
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
    const open = isOpen(q)
    if (e.key === "ArrowRight" || e.key === "Enter") {
      if (e.key === "Enter" && ["BUTTON", "A", "SUMMARY"].includes(t.tagName)) return
      e.preventDefault()
      go(1)
    } else if (e.key === "ArrowLeft") {
      e.preventDefault()
      go(-1)
    } else if (q.type === "single_choice") {
      const pos = Number(e.key) - 1
      if (!open && Number.isInteger(pos) && pos >= 0 && pos < q.options.length) {
        e.preventDefault()
        choose(orderOf(q)[pos])
      }
    } else if (e.key === " " && !open && mode() === "practice") {
      if (["BUTTON", "SUMMARY", "A"].includes(t.tagName)) return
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
  const bank = (root.dataset.bank || "sv").replace(/[^a-z0-9-]/gi, "")
  loadData(bank)
    .then((data) => {
      if (!root.isConnected) return
      if (!Array.isArray(data) || !data.length) throw new Error("empty")
      mount(root, data)
    })
    .catch(() => {
      if (!root.isConnected) return
      root.dataset.mounted = "false"
      root.innerHTML =
        '<p class="dvq-empty">题库加载失败，请刷新重试；也可以直接阅读本页下方的题目并展开答案自测。</p>'
    })
})
