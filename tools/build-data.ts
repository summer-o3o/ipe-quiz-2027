/**
 * tools/raw/exams/<회차>.json(PDF 원문, tools/extract_exams.py) + tools/authored/<회차>*.json(직접 쓴 분류·해설)
 * + tools/duplicates.json(같은 문제 손 연결)
 * → public/data/questions.json
 *
 * 사용: npm run data
 */
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { z } from 'zod'
import { dupKey, normalizeBlock, normalizeText } from '../src/data/normalize.ts'
import { loadGlossary, processGlosses } from './gloss.ts'
import { QuestionBankSchema, THEMES, type ExamInfo, type Question, type QuestionBank } from '../src/data/schema.ts'

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')

export interface RawQuestion {
  no: number
  oldSubjectNo: number
  oldSubject: string
  page: number
  stem: string
  body?: string
  bodyKind?: 'code' | 'box'
  choices: { label: string; text: string }[]
  answer: string[]
  images: { src: string; w: number; h: number }[]
  pdfExplanation?: string[]
  warn: string[]
}

export interface RawExam {
  exam: string
  year: number
  round: string
  file: string
  total: number
  questions: RawQuestion[]
}

const Label = z.string().regex(/^[1-4]$/)

export const AuthoredSchema = z.object({
  /** 2027 과목 1~4 (범위 밖이고 맞는 과목이 없으면 0) */
  subject: z.number().int().min(0).max(4),
  /** 2027 주요항목 key (src/data/topics.ts) */
  topic: z.string(),
  outOfScope: z.boolean().optional(),
  outReason: z.string().optional(),
  /** 분류가 확실하지 않을 때 이유 */
  uncertain: z.string().optional(),
  /** 채점 정답. 없으면 PDF 정답 */
  answer: Label.optional(),
  mismatch: z.string().optional(),
  ambiguous: z.string().optional(),
  correct: z.array(z.string()).min(1),
  wrong: z.record(Label, z.string()),
  steps: z.array(z.string()).optional(),
  vars: z.object({ title: z.string().optional(), cols: z.array(z.string()), rows: z.array(z.array(z.string())) }).optional(),
  notes: z.array(z.string()).optional(),
  /** 🔑 한 줄 요약 ("'키워드' 나오면 → 답", 줄바꿈으로 2줄까지) */
  key: z.string(),
  /** 형광펜: stem은 문제 글·박스, 1~4는 그 보기 글에서 글자 그대로 */
  marks: z.record(z.string(), z.array(z.string())),
  noKeys: z.record(z.string(), z.string()).optional(),
  themes: z.array(z.enum(THEMES)).optional(),
  /** PDF 글자 고치기 [원문 조각, 고친 글] (문제 글·박스·보기 모두) */
  fixes: z.array(z.tuple([z.string(), z.string()])).optional(),
  /** 보기 글 통째로 바꾸기 (표·세로 글처럼 PDF에서 깨진 보기) */
  choiceText: z.record(Label, z.string()).optional(),
  /** 보기를 코드 블록으로 보일 때 */
  choiceCode: z.record(Label, z.string()).optional(),
  /** 박스·코드 글 통째로 바꾸기 */
  body: z.string().optional(),
  bodyKind: z.enum(['code', 'box']).optional(),
  /** 그림 자동 인식이 잘못 잡은 그림 빼기 (번호 1부터) */
  dropImages: z.array(z.number().int()).optional(),
})
export type Authored = z.infer<typeof AuthoredSchema>

export interface Duplicates {
  /** 글자가 조금 달라 자동으로 못 찾은 같은 문제 묶음 */
  groups: string[][]
  /** 글자는 같지만 다른 문제로 볼 묶음 */
  notSame: string[][]
}

export interface Sources {
  exams: RawExam[]
  authored: Map<string, Authored>
  dup: Duplicates
}

/** 직접 만든 모의고사 세트 한 문제: 문제 글·보기·정답 + 분류·해설 (tools/sets/<세트>.json) */
export const SetQuestionSchema = AuthoredSchema.extend({
  stem: z.string().min(1),
  choices: z.record(Label, z.string().min(1)),
  answer: Label,
})

const SUBJECT_NAMES: Record<number, string> = { 1: '소프트웨어 개발', 2: '데이터베이스 구축', 3: '프로그래밍 언어 활용', 4: '정보시스템 구축관리' }

/** tools/sets/<세트>.json → 회차 하나(RawExam) + 문제별 해설 */
export function loadSets(dir: string): { exams: RawExam[]; authored: Map<string, Authored> } {
  const exams: RawExam[] = []
  const authored = new Map<string, Authored>()
  if (!existsSync(dir)) return { exams, authored }
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.json')).sort()) {
    const obj = JSON.parse(readFileSync(join(dir, f), 'utf8')) as Record<string, unknown>
    const meta = obj._set as { id: string; year: number; round: string } | undefined
    if (!meta) throw new Error(`${f}: _set(id·year·round)이 없어요`)
    const questions: RawQuestion[] = []
    for (const [k, v] of Object.entries(obj)) {
      if (k.startsWith('_')) continue
      const parsed = SetQuestionSchema.safeParse(v)
      if (!parsed.success) throw new Error(`${f} ${k}번: 형식 오류\n${z.prettifyError(parsed.error)}`)
      const { stem, choices, answer, ...a } = parsed.data
      const no = Number(k)
      questions.push({
        no,
        oldSubjectNo: a.subject,
        oldSubject: SUBJECT_NAMES[a.subject] ?? '',
        page: 0,
        stem,
        ...(a.body ? { body: a.body, bodyKind: a.bodyKind ?? 'box' } : {}),
        choices: ['1', '2', '3', '4'].map((l) => ({ label: l, text: choices[l] ?? '' })),
        answer: [answer],
        images: [],
        warn: [],
      })
      authored.set(`${meta.id}-${no}`, { ...a, answer })
    }
    questions.sort((x, y) => x.no - y.no)
    exams.push({ exam: meta.id, year: meta.year, round: meta.round, file: f, total: questions.length, questions })
  }
  return { exams, authored }
}

export function loadSources(): Sources {
  const dir = join(ROOT, 'tools/raw/exams')
  const sets = loadSets(join(ROOT, 'tools/sets'))
  const exams = [
    ...(existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(readFileSync(join(dir, f), 'utf8')) as RawExam) : []),
    ...sets.exams,
  ].sort((a, b) => a.year - b.year || a.exam.localeCompare(b.exam, undefined, { numeric: true }))
  if (!exams.length) throw new Error('문제가 없어요: tools/sets/*.json 을 만드세요.')
  const authored = new Map<string, Authored>(sets.authored)
  const adir = join(ROOT, 'tools/authored')
  for (const f of existsSync(adir) ? readdirSync(adir).filter((x) => x.endsWith('.json')).sort() : []) {
    const examId = f.replace(/(\.[a-z0-9]+)?\.json$/, '')
    const obj = JSON.parse(readFileSync(join(adir, f), 'utf8')) as Record<string, unknown>
    for (const [k, v] of Object.entries(obj)) {
      if (k.startsWith('_')) continue
      const id = `${examId}-${k}`
      const parsed = AuthoredSchema.safeParse(v)
      if (!parsed.success) throw new Error(`${f} ${k}번: 형식 오류\n${z.prettifyError(parsed.error)}`)
      if (authored.has(id)) throw new Error(`${f} ${k}번: 다른 파일에 이미 있음`)
      authored.set(id, parsed.data)
    }
  }
  const dupPath = join(ROOT, 'tools/duplicates.json')
  const dup = existsSync(dupPath) ? (JSON.parse(readFileSync(dupPath, 'utf8')) as Duplicates) : { groups: [], notSame: [] }
  return { exams, authored, dup }
}

function applyFixes(s: string, fixes: Authored['fixes']) {
  let out = s
  for (const [from, to] of fixes ?? []) out = out.split(from).join(to)
  return out
}

type Built = Omit<Question, 'seenIn' | 'dupIds'>

export function buildQuestion(ex: RawExam, r: RawQuestion, a: Authored): Built {
  const id = `${ex.exam}-${r.no}`
  const fix = (s: string) => applyFixes(normalizeText(s), a.fixes)
  const body = a.body ?? (r.body ? applyFixes(normalizeBlock(r.body), a.fixes) : undefined)
  const rawChoices = [...r.choices]
  for (const l of Object.keys(a.choiceText ?? {})) if (!rawChoices.some((c) => c.label === l)) rawChoices.push({ label: l, text: '' })
  rawChoices.sort((x, y) => x.label.localeCompare(y.label))
  const choices = rawChoices.map((c) => ({
    label: c.label,
    text: a.choiceText?.[c.label] ?? fix(c.text),
    ...(a.choiceCode?.[c.label] ? { code: a.choiceCode[c.label] } : {}),
  }))
  const drop = new Set(a.dropImages ?? [])
  const images = r.images.filter((_, i) => !drop.has(i + 1))
  const pdfAnswer = r.answer
  const answer = a.answer ?? pdfAnswer[0]
  if (!answer) throw new Error(`${id}: 정답이 없어요 (PDF 정답표에도 없음 → authored answer)`)
  if (pdfAnswer.length && pdfAnswer[0] !== answer && !a.mismatch) throw new Error(`${id}: 정답 ${answer}가 PDF 정답 ${pdfAnswer[0]}와 다른데 mismatch 이유가 없어요`)
  const wrong: Record<string, string> = {}
  for (const c of choices) if (c.label !== answer && a.wrong[c.label]) wrong[c.label] = a.wrong[c.label]
  return {
    id,
    exam: { id: ex.exam, year: ex.year, round: ex.round, no: r.no },
    oldSubjectNo: r.oldSubjectNo,
    oldSubject: r.oldSubject,
    subject: a.subject,
    topic: a.topic,
    outOfScope: a.outOfScope ?? a.topic.startsWith('x-'),
    ...(a.outReason ? { outReason: a.outReason } : {}),
    stem: fix(r.stem),
    ...(body ? { body, bodyKind: a.bodyKind ?? r.bodyKind ?? 'box' } : {}),
    choices,
    images,
    pick: 1,
    answer: [answer],
    pdfAnswer,
    ...(a.mismatch ? { mismatch: { pdfAnswer, reason: a.mismatch } } : {}),
    ...(a.ambiguous ? { ambiguous: a.ambiguous } : {}),
    explanation: {
      correct: a.correct,
      wrong,
      ...(a.steps ? { steps: a.steps } : {}),
      ...(a.vars ? { vars: a.vars } : {}),
      notes: a.notes ?? [],
    },
    keys: {
      line: a.key,
      stem: a.marks.stem ?? [],
      choices: Object.fromEntries(choices.map((c) => [c.label, a.marks[c.label] ?? []])),
      ...(a.noKeys ? { none: a.noKeys } : {}),
    },
    pdfExplanation: r.pdfExplanation ?? [],
    themes: a.themes ?? [],
    flags: { ...(a.uncertain ? { uncertain: a.uncertain } : {}) },
  }
}

/** 같은 문제 묶기: 글자 열쇠가 같거나 duplicates.json에 손으로 묶은 것 */
export function dupGroups(qs: Array<{ id: string; stem: string; choices: { text: string }[] }>, dup: Duplicates): string[][] {
  const parent = new Map<string, string>()
  const find = (x: string): string => {
    const p = parent.get(x) ?? x
    if (p === x) return x
    const r = find(p)
    parent.set(x, r)
    return r
  }
  const union = (a: string, b: string) => parent.set(find(b), find(a))
  const notSame = new Set(dup.notSame.map((g) => [...g].sort().join('|')))
  const byKey = new Map<string, string>()
  for (const q of qs) {
    const k = dupKey(q.stem, q.choices.map((c) => c.text))
    const prev = byKey.get(k)
    if (prev && !notSame.has([prev, q.id].sort().join('|'))) union(prev, q.id)
    else if (!prev) byKey.set(k, q.id)
  }
  const ids = new Set(qs.map((q) => q.id))
  for (const g of dup.groups) for (const x of g.slice(1)) if (ids.has(g[0]) && ids.has(x)) union(g[0], x)
  const groups = new Map<string, string[]>()
  for (const q of qs) {
    const r = find(q.id)
    groups.set(r, [...(groups.get(r) ?? []), q.id])
  }
  return [...groups.values()]
}

const LABELS = ['1', '2', '3', '4'] as const

/** 보기 번호 옮기기: 다른 회차의 같은 문제(보기 순서가 다를 수 있음)에 쓴 해설을 이 문제 번호에 맞춘다 */
export function remapAuthored(a: Authored, map: Record<string, string>): Authored {
  const re = <T>(o: Record<string, T> | undefined) =>
    o ? (Object.fromEntries(Object.entries(o).map(([k, v]) => [map[k] ?? k, v])) as Record<string, T>) : undefined
  return {
    ...a,
    ...(a.answer ? { answer: map[a.answer] as Authored['answer'] } : {}),
    wrong: re(a.wrong)!,
    marks: re(a.marks)!,
    ...(a.noKeys ? { noKeys: re(a.noKeys) } : {}),
    ...(a.choiceText ? { choiceText: re(a.choiceText) } : {}),
    ...(a.choiceCode ? { choiceCode: re(a.choiceCode) } : {}),
  }
}

/** 해설이 없는 문제: 글자 열쇠가 같은 다른 회차 문제에 쓴 해설을 가져온다 (정답이 같을 때만) */
export function reuseIndex(src: Sources) {
  const idx = new Map<string, { id: string; r: RawQuestion; a: Authored }>()
  for (const ex of src.exams)
    for (const r of ex.questions) {
      const id = `${ex.exam}-${r.no}`
      const a = src.authored.get(id)
      if (a && !idx.has(rawKey(r, a))) idx.set(rawKey(r, a), { id, r, a })
    }
  return (ex: RawExam, r: RawQuestion): { from: string; a: Authored; q: Built } | undefined => {
    const hit = idx.get(rawKey(r))
    if (!hit) return undefined
    const map: Record<string, string> = {}
    for (const c of hit.r.choices) {
      const k = dupKey(c.text, [])
      const to = r.choices.find((d) => dupKey(d.text, []) === k)
      if (!to) return undefined
      map[c.label] = to.label
    }
    if (new Set(Object.values(map)).size !== LABELS.length) return undefined
    const a = remapAuthored(hit.a, map)
    const ans = a.answer ?? map[hit.r.answer[0]]
    if (!r.answer.length || r.answer[0] !== ans) return undefined
    const q = reGloss(fitMarks(buildQuestion(ex, r, a)))
    return marksOk(q) ? { from: hit.id, a, q } : undefined
  }
}

/** 재사용한 형광펜 키워드를 이 회차 글자(띄어쓰기가 조금 다를 수 있음)에 맞추고, 🔑·해설 인용도 같이 바꾼다 */
function fitMarks(q: Built): Built {
  const esc = (c: string) => c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const ren = new Map<string, string>()
  const fit = (text: string, m: string) => {
    if (text.includes(m)) return m
    const chars = [...m.replace(/\s/g, '')]
    const hit = chars.length ? new RegExp(chars.map(esc).join('[ \\t]*'), 'i').exec(text)?.[0] : undefined
    if (hit) ren.set(m, hit)
    return hit
  }
  const fitAll = (text: string, ms: string[]) => ms.map((m) => fit(text, m)).filter((m): m is string => !!m)
  const stem = fitAll(q.stem + '\n' + (q.body ?? ''), q.keys.stem)
  const choices = Object.fromEntries(q.choices.map((c) => [c.label, fitAll(c.text, q.keys.choices[c.label] ?? [])]))
  const swap = (t: string) => {
    let out = t
    for (const [from, to] of ren) out = out.split(`'${from}'`).join(`'${to}'`)
    return out
  }
  return {
    ...q,
    explanation: {
      ...q.explanation,
      correct: q.explanation.correct.map(swap),
      wrong: Object.fromEntries(Object.entries(q.explanation.wrong).map(([k, v]) => [k, swap(v)])),
    },
    keys: { ...q.keys, line: swap(q.keys.line), stem, choices },
  }
}

let glossBook: ReturnType<typeof loadGlossary> | undefined
/** 보기 순서가 바뀌면 용어 뜻풀이가 처음 나오는 줄도 바뀌므로 다시 계산한다 */
function reGloss(q: Built): Built {
  glossBook ??= loadGlossary(ROOT)
  const stemText = [q.stem, q.body ?? ''].join('\n')
  const g = processGlosses({ correct: q.explanation.correct, wrong: q.explanation.wrong, answer: q.answer, choices: Object.fromEntries(q.choices.map((c) => [c.label, c.text])) }, glossBook, [stemText, ...q.choices.map((c) => c.text)].join('\n'))
  return { ...q, explanation: { ...q.explanation, correct: g.correct, wrong: g.wrong } }
}

/** 옮겨 온 형광펜이 이 회차 글에 다 맞는지 (안 맞으면 재사용하지 않고 직접 쓰게 둔다) */
function marksOk(q: Built): boolean {
  if (!q.keys.stem.length) return false
  if (q.choices.some((c) => !q.keys.choices[c.label]?.length && !q.keys.none?.[c.label])) return false
  const all = new Set([...q.keys.stem, ...Object.values(q.keys.choices).flat()])
  return [...q.keys.line.matchAll(/'([^']+)' 나오면/g)].every((m) => all.has(m[1]))
}

function rawKey(r: RawQuestion, a?: Authored) {
  return dupKey(applyFixes(normalizeText(r.stem), a?.fixes), r.choices.map((c) => a?.choiceText?.[c.label] ?? applyFixes(normalizeText(c.text), a?.fixes)))
}

export function buildBank(src: Sources): QuestionBank {
  const built: Built[] = []
  const exams: ExamInfo[] = []
  const reuse = reuseIndex(src)
  for (const ex of src.exams) {
    let ready = 0
    const subjects = new Map<number, string>()
    for (const r of ex.questions) {
      if (r.oldSubjectNo && !subjects.has(r.oldSubjectNo)) subjects.set(r.oldSubjectNo, r.oldSubject)
      const own = src.authored.get(`${ex.exam}-${r.no}`)
      const q = own ? buildQuestion(ex, r, own) : reuse(ex, r)?.q
      if (!q) continue
      built.push(q)
      ready++
    }
    exams.push({
      id: ex.exam,
      year: ex.year,
      round: ex.round,
      total: ex.total,
      ready,
      subjects: [...subjects.entries()].sort((a, b) => a[0] - b[0]).map(([no, name]) => ({ no, name })),
    })
  }
  // 같은 문제: 묶음 안의 회차 목록(오래된 순)과 id 목록
  const order = new Map(src.exams.map((e, i) => [e.exam, i]))
  const groups = dupGroups(built, src.dup)
  const groupOf = new Map<string, string[]>()
  for (const g of groups) {
    const sorted = [...g].sort((a, b) => (order.get(examOf(a)) ?? 0) - (order.get(examOf(b)) ?? 0))
    for (const id of g) groupOf.set(id, sorted)
  }
  const questions: Question[] = built.map((q) => {
    const g = groupOf.get(q.id) ?? [q.id]
    return { ...q, dupIds: g, seenIn: [...new Set(g.map(examOf))] }
  })
  const hash = createHash('sha256').update(JSON.stringify(questions)).digest('hex').slice(0, 8)
  return QuestionBankSchema.parse({
    version: `${questions.length}-${hash}`,
    generatedAt: new Date().toISOString(),
    exams: exams.filter((e) => e.ready > 0),
    questions,
  })
}

/** "2026-2-17" → "2026-2" */
export function examOf(id: string): string {
  return id.replace(/-\d+$/, '')
}

function main() {
  const src = loadSources()
  const bank = buildBank(src)
  const out = join(ROOT, 'public/data/questions.json')
  mkdirSync(dirname(out), { recursive: true })
  writeFileSync(out, JSON.stringify(bank))
  const multi = bank.questions.filter((q) => q.seenIn.length > 1).length
  console.log(`questions.json: ${bank.questions.length}문제 · 회차 ${bank.exams.length}개 · 여러 번 나온 문제 ${multi} · 버전 ${bank.version}`)
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main()
