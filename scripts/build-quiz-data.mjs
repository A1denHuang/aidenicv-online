// 生成刷题模块使用的题库 JSON（构建时运行，输出到 public/static/data/）。
//
// 题目来源：
// - 问答题：直接从 Quartz 渲染后的题库页面抽取，源文件仍是 content/ 下的 Markdown
//   （SV：学习笔记/SystemVerilog/自测题库/*.md；UVM：学习笔记/UVM/自测题库/index.md）。
// - 选择题：quiz-data/*.json，按 single_choice 结构维护。
// 改题只改这些源文件，构建时自动刷新 JSON。
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises"
import path from "node:path"
import { parse, serialize } from "parse5"

const projectRoot = process.cwd()
const outputRoot = path.join(projectRoot, "public")
const dataDir = path.join(outputRoot, "static", "data")

// 同一章号在问答题和选择题中统一使用的分类名
const SV_CATEGORY = {
  2: "数据类型",
  3: "过程语句和子程序",
  4: "连接设计和测试平台",
  5: "面向对象基础",
  6: "随机化",
  7: "线程与通信",
  8: "面向对象进阶",
  9: "功能覆盖率",
}
const SV_TAG = {
  2: "datatype",
  3: "procedural",
  4: "interface",
  5: "oop",
  6: "rand",
  7: "thread",
  8: "oop-adv",
  9: "coverage",
}

const BANKS = [
  {
    name: "sv",
    pages: { dir: "学习笔记/systemverilog/自测题库", match: /^\d+-.+\.html$/ },
    choice: "quiz-data/sv-choice.json",
    // 保留旧 id（sv-oop-q21 等），已有做题进度不丢失
    idOf: (q) =>
      `sv-${q.chapter === 8 ? "oop" : (SV_TAG[q.chapter] ?? `ch${q.chapter}`)}-${q.code.toLowerCase()}`,
    categoryOf: (q) => SV_CATEGORY[q.chapter] ?? q.category,
    chapterLabel: (n, cat) => `第 ${n} 章 · ${cat}`,
  },
  {
    name: "uvm",
    pages: { dir: "学习笔记/uvm/自测题库", match: /^index\.html$/ },
    idOf: (q) => `uvm-${q.code.toLowerCase()}`,
    categoryOf: (q) => q.category,
    chapterLabel: (_n, cat) => cat,
  },
]

// ---------- parse5 小工具 ----------
const isEl = (n, ...tags) => !!n && tags.includes(n.nodeName)
const attr = (n, name) => n.attrs?.find((a) => a.name === name)?.value
const setAttr = (n, name, value) => {
  const found = n.attrs.find((a) => a.name === name)
  if (found) found.value = value
  else n.attrs.push({ name, value })
}
const children = (n) => n?.childNodes ?? []
const text = (n) => (n.nodeName === "#text" ? n.value : children(n).map(text).join(""))
function find(n, pred) {
  if (pred(n)) return n
  for (const c of children(n)) {
    const hit = find(c, pred)
    if (hit) return hit
  }
  return null
}
function walk(n, fn) {
  fn(n)
  for (const c of children(n)) walk(c, fn)
}
const fragmentHtml = (nodes) =>
  nodes
    .map((n) => serialize({ nodeName: "#document-fragment", childNodes: [n] }))
    .join("")
    .trim()

// 把相对链接改写为“相对站点根目录”的路径（不带开头的 /），前端再按站点根解析。
function rewriteLinks(node, pageSlug) {
  walk(node, (n) => {
    if (n.nodeName === "a") {
      const slug = attr(n, "data-slug")
      const href = attr(n, "href") || ""
      if (slug) {
        const hash = href.includes("#") ? href.slice(href.indexOf("#")) : ""
        setAttr(n, "href", slug.replace(/\/index$/, "/") + hash)
        setAttr(n, "data-quiz-root", "")
      } else if (href.startsWith("#")) {
        setAttr(n, "href", pageSlug + href)
        setAttr(n, "data-quiz-root", "")
      }
      n.attrs = n.attrs.filter((a) => !["class", "data-slug"].includes(a.name))
    }
    if (n.attrs) n.attrs = n.attrs.filter((a) => a.name !== "id")
  })
}

function defaultDifficulty(source, kind) {
  if (source === "八股原题") return "面试高频"
  return ["问答", "判断说明"].includes(kind) ? "基础" : "进阶"
}

// ---------- 从一个渲染后的页面抽取问答题 ----------
async function extractPage(bank, file) {
  const dir = path.join(outputRoot, ...bank.pages.dir.split("/"))
  const html = await readFile(path.join(dir, file), "utf8")
  const doc = parse(html)
  const pageSlug = `${bank.pages.dir}/${file.replace(/\.html$/, "")}`.replace(/\/index$/, "/")
  const pageTitle = text(find(doc, (n) => isEl(n, "title")))
  const pageCategory = pageTitle.split("·")[1]?.trim().replace(/\s+/g, "") || ""
  const pageChapter = Number(file.match(/^(\d+)/)?.[1] ?? 0)
  const article = find(doc, (n) => isEl(n, "article"))
  const body = find(article, (n) => attr(n, "class")?.includes("markdown-preview-view")) ?? article
  const nodes = children(body).filter((n) => n.nodeName !== "#text" || n.value.trim())

  // 默认配套笔记：页面第一段的第二个站内链接
  const firstLinks = []
  walk(nodes[0], (n) => isEl(n, "a") && attr(n, "data-slug") && firstLinks.push(n))
  const pageNote = firstLinks[1]
    ? { slug: attr(firstLinks[1], "data-slug"), title: text(firstLinks[1]).trim() }
    : null

  const questions = []
  for (let i = 0; i < nodes.length; i++) {
    const h = nodes[i]
    if (!isEl(h, "h2", "h3")) continue
    h.childNodes = children(h).filter((c) => !(isEl(c, "a") && attr(c, "role") === "anchor"))
    const m = text(h)
      .trim()
      .match(/^([QEU])(\d+)\s*·\s*(.+)$/)
    if (!m) continue
    const [, letter, num, title] = m
    const anchor = attr(h, "id")

    const block = []
    for (
      let j = i + 1;
      j < nodes.length && !isEl(nodes[j], "h2", "h3") && !isEl(nodes[j], "hr");
      j++
    )
      block.push(nodes[j])

    const meta = text(block.shift())
    const source = meta.split("·")[0].trim()
    const kind = meta.match(/题型：\s*([^·\s]+)/)?.[1] ?? "问答"
    const pair = meta.match(/对应原题：\s*(Q\d+)/)?.[1] ?? null
    const category = meta.match(/分类：\s*([^·]+?)\s*(?:·|$)/)?.[1] ?? pageCategory
    const difficulty = meta.match(/难度：\s*(基础|进阶|面试高频)/)?.[1]

    const details = block.find((n) => isEl(n, "details"))
    if (!details) throw new Error(`${file} ${letter}${num} 缺少参考答案 <details>`)
    const answerNodes = children(details).filter(
      (n) => !isEl(n, "summary") && (n.nodeName !== "#text" || n.value.trim()),
    )

    let note = pageNote
    const rest = block.filter((n) => {
      if (n === details) return false
      if (isEl(n, "p") && !text(n).trim() && find(n, (c) => isEl(c, "span"))) return false
      if (isEl(n, "p") && text(n).trim().startsWith("配套笔记：")) {
        const a = find(n, (c) => isEl(c, "a") && !!attr(c, "data-slug"))
        if (a) note = { slug: attr(a, "data-slug"), title: text(a).trim() }
        return false
      }
      return true
    })
    let points = []
    const pIdx = rest.findIndex((n) => isEl(n, "p") && text(n).trim() === "考点")
    if (pIdx >= 0) {
      const list = rest[pIdx + 1]
      if (isEl(list, "ul", "ol")) {
        points = children(list).filter((n) => isEl(n, "li"))
        rest.splice(pIdx, 2)
      } else rest.splice(pIdx, 1)
    }
    for (const n of [...rest, ...answerNodes, ...points]) rewriteLinks(n, pageSlug)

    questions.push({
      code: `${letter}${num}`,
      chapter: pageChapter,
      category,
      difficulty: difficulty ?? defaultDifficulty(source, kind),
      type: "open",
      kind,
      source,
      pair,
      title: title.trim(),
      question: fragmentHtml(rest),
      points: points.map((li) => fragmentHtml(children(li))),
      answer: fragmentHtml(answerNodes),
      relatedNote: note?.slug ?? pageSlug,
      relatedNoteTitle: note?.title ?? "题库页面",
      sourcePage: `${pageSlug}#${anchor}`,
    })
  }
  return questions
}

async function buildBank(bank) {
  const dir = path.join(outputRoot, ...bank.pages.dir.split("/"))
  const files = (await readdir(dir)).filter((f) => bank.pages.match.test(f)).sort()
  if (!files.length) throw new Error(`没有找到题库页面：${dir}`)
  const open = (await Promise.all(files.map((f) => extractPage(bank, f)))).flat()

  // UVM 等没有章号的题库：按分类首次出现的顺序编号
  const order = new Map()
  for (const q of open) {
    if (!q.chapter) {
      if (!order.has(q.category)) order.set(q.category, order.size + 1)
      q.chapter = order.get(q.category)
    }
  }

  const all = open.map((q) => {
    const category = bank.categoryOf(q)
    return {
      ...q,
      id: bank.idOf(q),
      category,
      chapterLabel: bank.chapterLabel(q.chapter, category),
    }
  })

  if (bank.choice) {
    const choice = JSON.parse(await readFile(path.join(projectRoot, bank.choice), "utf8"))
    for (const q of choice) {
      if (q.type !== "single_choice") throw new Error(`${q.id}：未知题型 ${q.type}`)
      if (!Array.isArray(q.options) || q.options.length < 2) throw new Error(`${q.id}：选项不足`)
      if (!(q.answer >= 0 && q.answer < q.options.length)) throw new Error(`${q.id}：答案越界`)
      const category = bank.categoryOf(q)
      all.push({
        ...q,
        category,
        chapterLabel: bank.chapterLabel(q.chapter, category),
        source: "选择题",
        sourcePage: null,
      })
    }
  }

  all.sort((a, b) => a.chapter - b.chapter)
  const ids = new Set()
  for (const q of all) {
    if (ids.has(q.id)) throw new Error(`题目 id 重复：${q.id}`)
    ids.add(q.id)
  }
  await mkdir(dataDir, { recursive: true })
  const target = path.join(dataDir, `${bank.name}-questions.json`)
  await writeFile(target, JSON.stringify(all, null, 2) + "\n")
  const choiceCount = all.filter((q) => q.type === "single_choice").length
  console.log(
    `Quiz data [${bank.name}]: ${all.length} questions (${all.length - choiceCount} open, ${choiceCount} choice) → ${path.relative(projectRoot, target)}`,
  )
}

for (const bank of BANKS) await buildBank(bank)
