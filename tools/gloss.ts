/**
 * 해설 용어 뜻풀이 (tools/glossary.json).
 *
 * 한 문제 안에서 용어집 용어가 처음 나올 때 바로 뒤에 "(쉬운 뜻)"이 있어야 한다.
 * - 읽는 순서: 보기 A부터 차례로, 오답 보기는 그 오답 해설, 첫 정답 보기 자리에 정답 해설 전체
 * - 정답 해설은 결과·오답노트 화면에서 오답보다 먼저 나오므로, 앞 오답 줄과 상관없이 정답 줄 안에서 처음 나온 용어에도 뜻을 단다
 * - 괄호 안 글은 뜻풀이로 보고 용어를 찾지 않는다
 * - 뜻은 문맥에 따라 고른다 (contexts: 그 덩어리 → 그 줄 → 문제 전체 순서로 낱말을 찾음). 예) FSx 다중 AZ = 대기 파일 서버
 * - 굵은 글씨·따옴표 인용 안의 용어는 그 덩어리 뒤에 붙인다. 덩어리가 용어 그 자체가 아니면 "용어: 뜻"으로 어느 말의 뜻인지 밝힌다
 * - 용어집에서 만든 뜻풀이(자동)는 지우고 다시 만든다 → 용어집을 고치면 915문제가 같이 바뀐다
 * - 사람이 쓴 뜻풀이는 남기고, 그 덩어리 안에 뜻이 빠진 용어가 있으면 " / 용어: 뜻"을 덧붙인다
 *
 * processGlosses: 고친 줄과 바뀐 곳 목록. gloss-fill.ts는 쓰고, check-data.ts는 바뀔 곳을 경고한다
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

/**
 * tier 0: 문제 어디에 있든 먼저 보는 문맥 (예: FSx 문제의 다중 AZ)
 * tier 1(기본): 가까운 곳 → 줄 → 문제 순서로 보는 문맥
 * weak(tier 2): 흔한 낱말(서버·앱 등) 문맥. 앞 문맥을 모두 못 찾았을 때만 본다
 * local: 가까운 곳·덩어리·그 줄에서만 본다 (문제 전체 낱말로는 고르지 않음. 예: 사설 서브넷의 '데이터 센터' 문맥)
 * choice: 그 해설의 보기 글(정답 해설은 정답 보기 글)에 낱말이 그대로 있을 때만 (예: 보기에 'HTTP API'가 제품 이름으로 나올 때만 API Gateway HTTP API 뜻)
 */
/** all: choice 문맥에서 any와 함께 이 낱말도 모두 있어야 함 */
export interface GlossContext { any: string[]; all?: string[]; gloss: string; weak?: boolean; tier?: 0 | 1 | 2; local?: boolean; choice?: boolean }
/** cover: 사람이 쓴 뜻풀이에 이 낱말이 있으면 이미 풀린 것으로 본다 (예: 다중 AZ → "대기") */
export interface GlossEntry { gloss: string; aliases?: string[]; contexts?: GlossContext[]; old?: string[]; cover?: string[] }
export interface Glossary { terms: Record<string, GlossEntry>; oldGlosses?: string[] }
export interface Variant { text: string; canon: string; entry: GlossEntry }
export interface GlossBook { variants: Variant[]; known: Set<string> }

const allGlosses = (e: GlossEntry) => [e.gloss, ...(e.contexts ?? []).map((c) => c.gloss)]

export function makeBook(g: Glossary): GlossBook {
  const variants: Variant[] = []
  const known = new Set<string>(g.oldGlosses ?? [])
  for (const [canon, entry] of Object.entries(g.terms)) {
    for (const text of [canon, ...(entry.aliases ?? [])]) variants.push({ text, canon, entry })
    for (const s of [...allGlosses(entry), ...(entry.old ?? [])]) known.add(s)
  }
  variants.sort((a, b) => b.text.length - a.text.length)
  return { variants, known }
}

export function loadGlossary(root: string): GlossBook {
  return makeBook(JSON.parse(readFileSync(join(root, 'tools/glossary.json'), 'utf8')) as Glossary)
}

/**
 * 문맥에 맞는 뜻: 앞 단계(덩어리·가까운 곳 → 줄 → 보기 → 문제)부터, 같은 단계에선 낱말이 가장 먼저 나온 문맥.
 * tier 0이 먼저, 흔한 낱말(weak) 문맥은 맨 나중. local 문맥은 앞쪽 localCount 단계에서만 본다
 */
export function pickGloss(e: GlossEntry, levels: string[], localCount = levels.length, choiceText = ''): string {
  const tierOf = (c: GlossContext) => c.tier ?? (c.weak ? 2 : 1)
  for (const c of e.contexts ?? []) if (c.choice && c.any.some((w) => choiceText.includes(w)) && (c.all ?? []).every((w) => choiceText.includes(w))) return c.gloss
  for (const tier of [0, 1, 2]) {
    for (const [li, lv] of levels.entries()) {
      // 같은 단계에서는 낱말이 가장 먼저 나온 문맥
      let best: { at: number; gloss: string } | undefined
      for (const c of e.contexts ?? []) {
        if (tierOf(c) !== tier || c.choice) continue
        if (c.local && li >= localCount) continue
        for (const w of c.any) {
          const at = lv.indexOf(w)
          if (at >= 0 && (!best || at < best.at)) best = { at, gloss: c.gloss }
        }
      }
      if (best) return best.gloss
    }
  }
  return e.gloss
}

const WORD = /[A-Za-z0-9\-@]/
const ALNUM = /[A-Za-z0-9]/
interface Hit { start: number; end: number; v: Variant }

/** 괄호 밖에서 용어를 긴 것부터 겹치지 않게 찾는다 */
export function findTerms(text: string, vs: Variant[]): Hit[] {
  const taken = new Array<boolean>(text.length).fill(false)
  let depth = 0
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '(') depth++
    if (depth > 0) taken[i] = true
    if (text[i] === ')') depth = Math.max(0, depth - 1)
  }
  const hits: Hit[] = []
  for (const v of vs) {
    let from = 0
    for (;;) {
      const i = text.indexOf(v.text, from)
      if (i < 0) break
      from = i + 1
      const j = i + v.text.length
      if (ALNUM.test(v.text[0]) && i > 0 && WORD.test(text[i - 1])) continue
      if (ALNUM.test(v.text[v.text.length - 1]) && j < text.length && WORD.test(text[j])) continue
      let free = true
      for (let k = i; k < j; k++) if (taken[k]) { free = false; break }
      if (!free) continue
      for (let k = i; k < j; k++) taken[k] = true
      hits.push({ start: i, end: j, v })
    }
  }
  return hits.sort((a, b) => a.start - b.start)
}

/** s가 용어집 뜻(들을 " + "로 이은 것)인지 */
function coveredByKnown(s: string, known: Set<string>): boolean {
  if (known.has(s)) return true
  let i = s.indexOf(' + ')
  while (i >= 0) {
    if (known.has(s.slice(0, i)) && coveredByKnown(s.slice(i + 3), known)) return true
    i = s.indexOf(' + ', i + 1)
  }
  return false
}

/** 괄호 안 글이 용어집에서 만든 뜻풀이인지: "뜻", "뜻 + 뜻", "용어: 뜻 / 용어: 뜻" */
export function isAutoGloss(g: string, known: Set<string>): boolean {
  return g.split(' / ').every((p) => coveredByKnown(p.replace(/^[^:()]{1,40}: /, ''), known))
}

/** 맨 바깥 괄호 묶음 [시작, 끝) 목록 */
function parenGroups(text: string): Array<[number, number]> {
  const out: Array<[number, number]> = []
  let depth = 0
  let st = -1
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '(') { if (depth === 0) st = i; depth++ }
    else if (text[i] === ')' && depth > 0) { depth--; if (depth === 0) out.push([st, i + 1]) }
  }
  return out
}

/** 자동 뜻풀이 괄호를 모두 지운다 */
export function stripAuto(line: string, known: Set<string>): string {
  let out = line
  for (const [a, b] of parenGroups(line).reverse()) if (isAutoGloss(line.slice(a + 1, b - 1), known)) out = out.slice(0, a) + out.slice(b)
  return out
}

interface Span { start: number; end: number; inner: string }
function spansOf(text: string): Span[] {
  const out: Span[] = []
  for (const m of text.matchAll(/\*\*(.+?)\*\*/g)) out.push({ start: m.index, end: m.index + m[0].length, inner: m[1] })
  for (const m of text.matchAll(/'([^'\n]+)'/g)) {
    const s = { start: m.index, end: m.index + m[0].length, inner: m[1] }
    if (!out.some((o) => s.start < o.end && s.end > o.start)) out.push(s)
  }
  return out.sort((a, b) => a.start - b.start)
}

/** choices: 보기 글 (라벨 → 글). 정답 해설은 정답 보기 글, 오답 해설은 그 보기 글을 문제 전체보다 먼저 문맥으로 본다 */
export interface GlossLines { correct: string[]; wrong: Record<string, string>; answer: string[]; choices?: Record<string, string> }
export interface GlossResult {
  correct: string[]
  wrong: Record<string, string>
  /** 바뀐 줄 위치 (예: "오답 B") */
  changed: string[]
}

/**
 * 보기 순서대로 해설 줄을 돌며 자동 뜻풀이를 다시 만든다.
 * context: 문제 글·보기 글 (문맥 고를 때 마지막 단계)
 */
export function processGlosses(q: GlossLines, book: GlossBook, context = ''): GlossResult {
  const { variants: vs, known } = book
  const labels = [...new Set([...q.answer, ...Object.keys(q.wrong)])].sort()
  const firstAnswer = [...q.answer].sort()[0]
  // 문맥은 자동 뜻풀이를 지운 글에서 찾는다 (옛 뜻풀이 낱말이 문맥을 잘못 고르지 않게)
  const qText = [context, ...[...q.correct, ...Object.values(q.wrong)].map((l) => stripAuto(l, known))].join('\n')
  let done = new Set<string>()
  const changed: string[] = []

  const doLine = (input: string, where: string, own: string, ownChoice: string): string => {
    let line = stripAuto(input, known)
    const near = (h?: Hit) => (h ? [line.slice(Math.max(0, h.start - 6), h.end + 12)] : [])
    const levels = (span: string, h?: Hit) => [...near(h), span, line, own, qText]
    const pick = (e: GlossEntry, span: string, h?: Hit) => pickGloss(e, levels(span, h), near(h).length + 2, ownChoice)
    const label = (h: Hit, span: string) => `${h.v.text}: ${pick(h.v.entry, span, h)}`
    const compose = (inner: string, hs: Hit[]): string => {
      const uniq: Hit[] = []
      for (const h of hs) if (!uniq.some((u) => u.v.canon === h.v.canon)) uniq.push(h)
      if (uniq.length === 1 && inner === uniq[0].v.text) return pick(uniq[0].v.entry, inner, uniq[0])
      const parts = inner.split(/\s*\+\s*/)
      // "뜻 + 뜻"은 뜻에 쉼표가 없을 때만 (쉼표가 있으면 두 뜻이 이어 붙은 것처럼 읽혀서 "용어: 뜻" 형식으로)
      const glosses = uniq.map((u) => pick(u.v.entry, u.v.text, u))
      if (parts.length === uniq.length && parts.every((p, i) => p === uniq[i].v.text) && glosses.every((g) => !g.includes(','))) return glosses.join(' + ')
      return uniq.map((u) => label(u, inner)).join(' / ')
    }
    // 굵은 용어가 용어집 용어 그대로면 사람이 쓴 뜻도 용어집 값으로 맞춘다 (915문제 같은 뜻)
    const bm = line.match(/^\*\*(.+?)\*\*\(([^()]*)\)/)
    const ex = bm ? vs.find((v) => v.text === bm[1]) : undefined
    if (bm && ex) line = `**${bm[1]}**(${pick(ex.entry, bm[1])})` + line.slice(bm[0].length)

    const spans = spansOf(line)
    const hits = findTerms(line, vs)
    const edits: Array<{ a: number; b: number; text: string }> = []
    const handled = new Set<Span>()
    for (const h of hits) {
      if (done.has(h.v.canon)) continue
      const sp = spans.find((s) => h.start < s.end && h.end > s.start)
      if (sp) {
        if (handled.has(sp)) continue
        handled.add(sp)
        const inSpan = hits.filter((x) => x.start < sp.end && x.end > sp.start)
        const fresh = inSpan.filter((x) => !done.has(x.v.canon))
        for (const x of inSpan) done.add(x.v.canon)
        if (line[sp.end] === '(') {
          // 사람이 쓴 뜻풀이: 뜻이 빠진 용어만 덧붙인다
          const grp = parenGroups(line.slice(sp.end))[0]
          const a = sp.end + 1
          const b = sp.end + grp[1] - 1
          // 사람이 쓴 뜻 안의 "용어: 뜻" 조각이 용어집 뜻이면 지금 문맥의 뜻으로 맞추고, 같은 용어 조각이 두 번이면 하나만 남긴다
          const seenLab = new Set<string>()
          const g = line.slice(a, b).split(' / ').filter((part) => {
            const lab = part.match(/^([^:()]{1,40}): /)?.[1]
            if (!lab) return true
            if (seenLab.has(lab)) return false
            seenLab.add(lab)
            return true
          }).map((part) => {
            const m = part.match(/^([^:()]{1,40}): (.+)$/)
            const v = m && known.has(m[2]) ? vs.find((x) => x.text === m[1]) : undefined
            return m && v ? `${m[1]}: ${pick(v.entry, sp.inner)}` : part
          }).join(' / ')
          if (g !== line.slice(a, b)) edits.push({ a, b, text: g })
          const covered = (x: Hit) => sp.inner === x.v.text || sp.inner.endsWith(x.v.text) || g.includes(`${x.v.text}:`) ||
            [...allGlosses(x.v.entry), ...(x.v.entry.cover ?? [])].some((s) => g.includes(s))
          const lack = fresh.filter((x, i) => !covered(x) && fresh.findIndex((y) => y.v.canon === x.v.canon) === i)
          if (lack.length) {
            const i = edits.findIndex((e) => e.a === a)
            if (i >= 0) edits.splice(i, 1)
            edits.push({ a, b, text: `${g} / ${lack.map((x) => label(x, sp.inner)).join(' / ')}` })
          }
          continue
        }
        const isBold = line.startsWith('**', sp.start)
        edits.push({ a: sp.end, b: sp.end, text: `(${compose(sp.inner, isBold ? inSpan : fresh)})` })
        continue
      }
      done.add(h.v.canon)
      if (line[h.end] === '(') continue
      edits.push({ a: h.end, b: h.end, text: `(${pick(h.v.entry, h.v.text, h)})` })
    }
    for (const e of edits.sort((x, y) => y.a - x.a)) line = line.slice(0, e.a) + e.text + line.slice(e.b)
    if (line !== input) changed.push(where)
    return line
  }

  const correct = [...q.correct]
  const wrong = { ...q.wrong }
  const ch = q.choices ?? {}
  const answerText = q.answer.map((a) => ch[a] ?? '').join('\n')
  const ownCorrect = [answerText, ...q.correct.map((l) => stripAuto(l, known))].join('\n')
  for (const l of labels) {
    if (l === firstAnswer) {
      // 정답 이유는 화면마다 자리가 다르다: 한 문제씩 풀기는 보기 순서(첫 정답 보기 아래), 결과·오답노트는 오답보다 먼저.
      // 그래서 정답 줄은 앞 오답 줄과 상관없이 그 안에서 처음 나온 용어에 뜻을 단다
      const before = done
      done = new Set<string>()
      correct.forEach((c, i) => { correct[i] = doLine(c, `정답 ${i + 1}줄`, ownCorrect, answerText) })
      done = new Set([...before, ...done])
    }
    else if (wrong[l] !== undefined) wrong[l] = doLine(wrong[l], `오답 ${l}`, ch[l] ?? '', ch[l] ?? '')
  }
  return { correct, wrong, changed }
}
