// 从 Quartz 渲染后的「SV 自测题库」章节页抽取题目，生成刷题模块使用的 JSON。
// 题目的唯一来源仍是 content/学习笔记/SystemVerilog/自测题库/*.md：
// 改题只改 Markdown，构建时自动刷新 public/static/data/sv-questions.json。
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises"
import path from "node:path"
import { parse, serialize } from "parse5"

const projectRoot = process.cwd()
const outputRoot = path.join(projectRoot, "public")
const bankSlug = "学习笔记/systemverilog/自测题库"
const bankDir = path.join(outputRoot, ...bankSlug.split("/"))
const target = path.join(outputRoot, "static", "data", "sv-questions.json")

const CATEGORY_TAG = {
  数据类型: "datatype",
  过程语句和子程序: "procedural",
  连接设计和测试平台: "interface",
  随机化: "rand",
  线程与通信: "thread",
  面向对象: "oop",
  功能覆盖率: "coverage",
}

// ---------- parse5 小工具 ----------
const isEl = (n, tag) => n && n.nodeName === tag
const attr = (n, name) => n.attrs?.find((a) => a.name === name)?.value
const setAttr = (n, name, value) => {
  const found = n.attrs.find((a) => a.name === name)
  if (found) found.value = value
  else n.attrs.push({ name, value })
}
const children = (n) => n.childNodes ?? []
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

// 把相对链接改写为“相对站点根目录”的路径（不带开头的 /），前端再按站点根解析，
// 这样无论站点部署在域名根目录还是子路径下都能跳转正确。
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

function difficultyOf(source, kind) {
  if (source === "八股原题") return "面试高频"
  return ["问答", "判断说明"].includes(kind) ? "基础" : "进阶"
}

// ---------- 抽取一个章节页 ----------
async function extractChapter(file) {
  const html = await readFile(path.join(bankDir, file), "utf8")
  const doc = parse(html)
  const pageSlug = `${bankSlug}/${file.replace(/\.html$/, "")}`
  const titleNode = find(doc, (n) => isEl(n, "title"))
  const category = text(titleNode).split("·")[1]?.trim().replace(/\s+/g, "") || file
  const chapterNo = Number(file.match(/^(\d+)/)?.[1] ?? 0)
  const article = find(doc, (n) => isEl(n, "article"))
  const body = find(article, (n) => attr(n, "class")?.includes("markdown-preview-view")) ?? article
  const nodes = children(body).filter((n) => n.nodeName !== "#text" || n.value.trim())

  // 第一段的第二个站内链接 = 本章配套笔记
  const firstLinks = []
  walk(nodes[0], (n) => isEl(n, "a") && attr(n, "data-slug") && firstLinks.push(n))
  const relatedNote = firstLinks[1] ? attr(firstLinks[1], "data-slug") : bankSlug + "/"
  const relatedNoteTitle = firstLinks[1] ? text(firstLinks[1]).trim() : "题库首页"

  const questions = []
  for (let i = 0; i < nodes.length; i++) {
    const h = nodes[i]
    if (!isEl(h, "h2")) continue
    h.childNodes = children(h).filter((c) => !(isEl(c, "a") && attr(c, "role") === "anchor"))
    const heading = text(h).trim()
    const m = heading.match(/^([QE])(\d+)\s*·\s*(.+)$/)
    if (!m) continue
    const [, letter, num, title] = m
    const anchor = attr(h, "id")

    const block = []
    for (let j = i + 1; j < nodes.length && !isEl(nodes[j], "h2") && !isEl(nodes[j], "hr"); j++)
      block.push(nodes[j])

    const metaNode = block.shift()
    const meta = text(metaNode)
    const source = meta.includes("八股原题") ? "八股原题" : "扩展练习"
    const kind = meta.match(/题型：\s*([^·\s]+)/)?.[1] ?? "问答"
    const pair = meta.match(/对应原题：\s*(Q\d+)/)?.[1]

    const details = block.find((n) => isEl(n, "details"))
    if (!details) throw new Error(`${file} ${letter}${num} 缺少参考答案 <details>`)
    const answerNodes = children(details).filter(
      (n) => !isEl(n, "summary") && (n.nodeName !== "#text" || n.value.trim()),
    )

    // 去掉题目之间用于锚点的 <p><span id=…></span></p>
    const rest = block.filter(
      (n) => n !== details && !(isEl(n, "p") && !text(n).trim() && find(n, (c) => isEl(c, "span"))),
    )
    // 「考点」段落及其后的列表单独存放，作为可折叠提示
    let points = []
    const pIdx = rest.findIndex((n) => isEl(n, "p") && text(n).trim() === "考点")
    if (pIdx >= 0) {
      const list = rest[pIdx + 1]
      if (isEl(list, "ul") || isEl(list, "ol")) {
        points = children(list).filter((n) => isEl(n, "li"))
        rest.splice(pIdx, 2)
      } else rest.splice(pIdx, 1)
    }

    for (const n of [...rest, ...answerNodes, ...points]) rewriteLinks(n, pageSlug)

    const tag = CATEGORY_TAG[category] ?? `ch${chapterNo}`
    questions.push({
      id: `sv-${tag}-${letter.toLowerCase()}${num.padStart(2, "0")}`,
      code: `${letter}${num}`,
      chapter: chapterNo,
      category,
      difficulty: difficultyOf(source, kind),
      type: "open",
      kind,
      source,
      pair: pair ?? null,
      title: title.trim(),
      question: fragmentHtml(rest),
      points: points.map((li) => fragmentHtml(children(li))),
      answer: fragmentHtml(answerNodes),
      relatedNote,
      relatedNoteTitle,
      sourcePage: `${pageSlug}#${anchor}`,
      tags: [source, kind],
    })
  }
  return questions
}

const files = (await readdir(bankDir)).filter((f) => /^\d+-.+\.html$/.test(f)).sort()
if (!files.length) throw new Error(`没有找到题库章节页：${bankDir}`)
const all = (await Promise.all(files.map(extractChapter))).flat()
all.sort(
  (a, b) =>
    a.chapter - b.chapter ||
    Number(a.code.slice(1)) - Number(b.code.slice(1)) ||
    (a.code[0] === "Q" ? -1 : 1),
)

const ids = new Set()
for (const q of all) {
  if (ids.has(q.id)) throw new Error(`题目 id 重复：${q.id}`)
  ids.add(q.id)
}

await mkdir(path.dirname(target), { recursive: true })
await writeFile(target, JSON.stringify(all, null, 2) + "\n")
console.log(
  `Quiz data: ${all.length} questions from ${files.length} chapters → ${path.relative(projectRoot, target)}`,
)
