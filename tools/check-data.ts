/**
 * 데이터 검사. 오류가 하나도 없으면 마지막 줄에 "문제 없음"을 출력한다.
 *
 * - 회차마다 뽑힌 문제 수·보기 4개·정답
 * - 문제마다: 과목·유형이 출제기준 표(src/data/topics.ts)와 맞는지, 범위 밖 표시
 * - 해설 형식: 정답 줄·오답 줄 "**용어**(쉬운 뜻): 이유", 오답 이유 빠짐없이, 🔑 "'키워드' 나오면 → 답"
 * - 형광펜 키워드가 문제 글·보기 글에 글자 그대로 있는지, 해설의 따옴표 인용이 키워드인지
 * - 코드 문제는 변수표, 계산 문제는 단계별 풀이
 * - 영어 약어는 처음 나올 때 풀어 쓰기 (용어집 tools/glossary.json 또는 바로 뒤 괄호)
 * - 뜻풀이 경고 0 (tools/gloss.ts)
 *
 * 사용: npm run check:data
 */
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { QuestionBankSchema } from '../src/data/schema.ts'
import { topicByKey } from '../src/data/topics.ts'
import { buildBank, loadSources, ROOT } from './build-data.ts'
import { loadGlossary, processGlosses } from './gloss.ts'

const errors: string[] = []
const warns: string[] = []
const err = (m: string) => errors.push(m)
const glossWarns: string[] = []
const uncertain: string[] = []
const parenBalanced = (s: string) => (s.match(/\(/g) ?? []).length === (s.match(/\)/g) ?? []).length
/** 약어로 보지 않는 대문자 낱말 (보기 글자·코드 값 등) */
const ACRONYM_SKIP = new Set(['OK', 'ID', 'IT', 'SW', 'HW', 'II', 'III', 'IV', 'VI', 'SELECT', 'FROM', 'WHERE', 'UPDATE', 'SET', 'INSERT', 'INTO', 'DELETE', 'GRANT', 'REVOKE', 'TO', 'ON', 'CREATE', 'TABLE', 'DROP', 'ALTER', 'VIEW', 'INDEX', 'BETWEEN', 'NOT', 'NULL', 'IN', 'LIKE', 'GROUP', 'BY', 'ORDER', 'HAVING', 'COMMIT', 'ROLLBACK', 'DISTINCT', 'UNION', 'ALL', 'CASCADE', 'RESTRICT', 'JOIN', 'VALUES', 'AS', 'ASC', 'DESC', 'COUNT', 'SUM', 'AVG', 'MAX', 'MIN', 'OR', 'AND', 'NO', 'PASS', 'RETURN', 'TRIGGER', 'PROCEDURE', 'FUNCTION', 'BEGIN', 'DECLARE', 'REPLACE', 'TRUNCATE', 'RENAME', 'INTERSECT', 'EXCEPT', 'MINUS', 'ADD', 'IS', 'TABLE', 'KEY', 'PRIMARY', 'FOREIGN', 'REFERENCES', 'CHECK', 'DEFAULT', 'UNIQUE', 'EXISTS', 'ANY', 'SOME', 'INNER', 'OUTER', 'LEFT', 'RIGHT', 'FULL', 'CROSS', 'NATURAL', 'USING', 'WHEN', 'THEN', 'ELSE', 'END'])

/** 해설 줄에서 처음 나온 영어 약어가 풀어 쓰이지 않았으면 그 약어 */
export function unexplainedAcronyms(lines: string[], glossTerms: Set<string>, codeWords: Set<string> = new Set()): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const raw of lines) {
    const line = raw.replaceAll('**', '')
    // 괄호 안은 풀이로 본다
    let depth = 0
    let plain = ''
    for (const ch of line) {
      if (ch === '(') depth++
      plain += depth > 0 ? ' ' : ch
      if (ch === ')') depth = Math.max(0, depth - 1)
    }
    for (const m of plain.matchAll(/(?<![A-Za-z0-9])([A-Z][A-Z0-9]{1,}[a-z]?)(?![A-Za-z0-9])/g)) {
      const w = m[1]
      if (ACRONYM_SKIP.has(w) || codeWords.has(w) || /^[A-Z]\d+$/.test(w) || /^[A-J]{2,}$/.test(w) || seen.has(w)) continue
      seen.add(w)
      const after = line.slice(m.index + w.length)
      if (!glossTerms.has(w) && !after.startsWith('(')) out.push(w)
    }
  }
  return out
}

function main() {
  const src = loadSources()
  // 1) 회차 원문
  for (const ex of src.exams) {
    if (ex.questions.length !== ex.total || ex.total !== 100) warns.push(`${ex.exam}: 뽑힌 문제 ${ex.questions.length}개`)
    for (const r of ex.questions) {
      const id = `${ex.exam}-${r.no}`
      if (!src.authored.has(id)) continue
      if (r.choices.length + Object.keys(src.authored.get(id)?.choiceText ?? {}).filter((l) => !r.choices.some((c) => c.label === l)).length !== 4) err(`${id}: 보기가 ${r.choices.length}개 (PDF 다시 뽑기 확인)`)
    }
  }
  const rawIds = new Set(src.exams.flatMap((e) => e.questions.map((r) => `${e.exam}-${r.no}`)))
  for (const id of src.authored.keys()) if (!rawIds.has(id)) err(`authored ${id}: PDF 원문에 없는 문제`)

  // 2) 합친 데이터
  let bank
  try {
    bank = buildBank(src)
  } catch (e) {
    err(`데이터 합치기 실패: ${(e as Error).message}`)
    report()
    return
  }
  const parsed = QuestionBankSchema.safeParse(bank)
  if (!parsed.success) err(`타입 검사 실패: ${parsed.error.message}`)

  const glossary = loadGlossary(ROOT)
  const glossTerms = new Set(glossary.variants.map((v) => v.text))
  for (const q of bank.questions) {
    const tag = q.id
    if (q.flags.uncertain) uncertain.push(`${tag}: ${q.flags.uncertain}`)
    const t = topicByKey(q.topic)
    if (!t) err(`${tag}: 없는 유형 ${q.topic}`)
    else {
      if (t.subject !== 0 && t.subject !== q.subject) err(`${tag}: 유형 ${q.topic}는 ${t.subject}과목인데 subject ${q.subject}`)
      if (t.subject === 0 && !q.outOfScope) err(`${tag}: 범위 밖 유형 ${q.topic}인데 outOfScope가 아님`)
    }
    if (q.outOfScope && !q.outReason && !q.topic.startsWith('x-')) err(`${tag}: 범위 밖 이유(outReason)가 없음`)
    if (!q.outOfScope && q.subject === 0) err(`${tag}: 범위 안 문제인데 과목이 0`)
    const labels = q.choices.map((c) => c.label)
    labels.forEach((l, i) => {
      if (l !== String(i + 1)) err(`${tag}: 보기 순서가 1부터 차례대로가 아님`)
    })
    for (const c of q.choices) if (!c.text.trim() && !c.code) err(`${tag}: 보기 ${c.label}가 비어 있음 (authored choiceText)`)
    const answer = q.answer[0]
    const wrongLabels = labels.filter((l) => l !== answer)
    for (const l of wrongLabels) {
      const why = q.explanation.wrong[l]
      if (!why) err(`${tag}: 오답 ${l}의 이유가 없음`)
      else if (why.length < 12) err(`${tag}: 오답 ${l}의 이유가 너무 짧음`)
    }
    // 형광펜
    const stemText = [q.stem, q.body ?? ''].join('\n')
    if (q.keys.stem.length === 0 && !q.keys.none?.stem) err(`${tag}: 문제 글 키워드가 없음`)
    for (const k of q.keys.stem) if (!stemText.includes(k)) err(`${tag}: 문제 글에 키워드 "${k}"가 없음`)
    for (const c of q.choices) {
      const ks = q.keys.choices[c.label] ?? []
      if (ks.length === 0 && !q.keys.none?.[c.label]) err(`${tag}: 보기 ${c.label} 키워드가 없음`)
      for (const k of ks) if (!c.text.includes(k) && !(c.code ?? '').includes(k)) err(`${tag}: 보기 ${c.label}에 키워드 "${k}"가 없음`)
    }
    const allKeys = [...q.keys.stem, ...Object.values(q.keys.choices).flat()]
    for (const k of [...allKeys, q.keys.line]) if (!parenBalanced(k)) err(`${tag}: 키워드 괄호 짝이 안 맞음 "${k}"`)
    // 해설 형식
    const exLines = [...q.explanation.correct, ...Object.values(q.explanation.wrong)]
    for (const line of [...exLines, ...q.explanation.notes, ...(q.explanation.steps ?? [])]) {
      if (!parenBalanced(line)) err(`${tag}: 해설 괄호 짝이 안 맞음 "${line.slice(0, 40)}"`)
      if (/니다[.]?/.test(line)) err(`${tag}: 해설에 원문 어미("니다")가 있음 "${line.slice(0, 40)}"`)
      if ((line.match(/\*\*/g) ?? []).length % 2) err(`${tag}: 굵은 글씨 ** 짝이 안 맞음 "${line.slice(0, 40)}"`)
    }
    for (const line of exLines) {
      for (const m of line.matchAll(/'([^']+)'/g)) {
        if (!allKeys.includes(m[1])) err(`${tag}: 따옴표 '${m[1]}'가 형광펜 키워드가 아님 (지문 글자 그대로 키워드만 인용)`)
      }
    }
    if (!q.explanation.correct[0]?.startsWith('**')) err(`${tag}: 정답 첫 줄이 "**용어**(뜻):"로 시작하지 않음`)
    for (const [l, w] of Object.entries(q.explanation.wrong)) if (!w.startsWith('**')) err(`${tag}: 오답 ${l} 줄이 "**용어**(뜻):"로 시작하지 않음`)
    const keyLines = q.keys.line.split('\n')
    if (keyLines.length > 2) err(`${tag}: 🔑 줄이 2줄보다 많음`)
    for (const r of keyLines) {
      if (!r.includes('→')) err(`${tag}: 🔑 줄에 "→"가 없음 "${r}"`)
      if (!/^'[^']+' 나오면 →/.test(r)) err(`${tag}: 🔑 줄은 "'키워드' 나오면 → 답" 형식 "${r}"`)
      const kw = r.match(/^'([^']+)'/)?.[1]
      if (kw && !allKeys.includes(kw)) err(`${tag}: 🔑 키워드 '${kw}'가 형광펜 키워드가 아님`)
    }
    // 코드·계산
    if (q.themes.includes('code') && !q.explanation.vars) err(`${tag}: 코드 문제인데 변수표(vars)가 없음`)
    if (q.themes.includes('calc') && !q.explanation.steps?.length) err(`${tag}: 계산 문제인데 단계별 풀이(steps)가 없음`)
    if (q.explanation.vars) for (const row of q.explanation.vars.rows) if (row.length !== q.explanation.vars.cols.length) err(`${tag}: 변수표 칸 수가 머리줄과 다름`)
    // 약어 풀어 쓰기
    const glossed = processGlosses({ correct: q.explanation.correct, wrong: q.explanation.wrong, answer: q.answer, choices: Object.fromEntries(q.choices.map((c) => [c.label, c.text])) }, glossary, [stemText, ...q.choices.map((c) => c.text)].join('\n'))
    for (const m of glossed.changed) glossWarns.push(`${tag} ${m}`)
    const order = [...glossed.correct, ...wrongLabels.map((l) => glossed.wrong[l] ?? '')]
    const codeWords = new Set([q.bodyKind === 'code' ? (q.body ?? '') : '', ...q.choices.map((c) => c.code ?? '')].join(' ').match(/[A-Z][A-Z0-9]+/g) ?? [])
    for (const w of unexplainedAcronyms(order, glossTerms, codeWords)) err(`${tag}: 영어 약어 ${w}를 처음 나올 때 풀어 쓰지 않음 (용어집에 넣거나 바로 뒤에 괄호)`)
    for (const img of [...q.images.map((i) => i.src), ...q.choices.flatMap((c) => (c.image ? [c.image] : []))]) {
      if (!existsSync(join(ROOT, 'public', img))) err(`${tag}: 그림 파일 없음 ${img}`)
    }
  }

  // 3) 진행 상황
  for (const ex of bank.exams) console.log(`${ex.id}: ${ex.ready}/${ex.total}문제`)
  const bySubj = [0, 1, 2, 3, 4].map((s) => bank.questions.filter((q) => q.subject === s && !q.outOfScope).length)
  console.log(`2027 과목별 (범위 안): 1과목 ${bySubj[1]} · 2과목 ${bySubj[2]} · 3과목 ${bySubj[3]} · 4과목 ${bySubj[4]} · 범위 밖 ${bank.questions.filter((q) => q.outOfScope).length}`)
  const mm = bank.questions.filter((q) => q.mismatch).map((q) => q.id)
  console.log(`PDF 정답과 다름 (${mm.length}): ${mm.join(', ') || '없음'}`)
  console.log(`분류 확신 없음 (${uncertain.length})`)
  for (const l of uncertain) console.log(`  · ${l}`)
  console.log(`뜻풀이 경고 (${glossWarns.length}) — 고치기: npm run data && npx tsx tools/gloss-fill.ts`)
  for (const l of glossWarns) console.log(`  · ${l}`)
  if (glossWarns.length) err(`뜻풀이 경고 ${glossWarns.length}개`)
  report()
}

function report() {
  for (const w of warns) console.log(`  참고: ${w}`)
  if (errors.length) {
    for (const e of errors) console.log(`  ✕ ${e}`)
    console.log(`오류 ${errors.length}개`)
    process.exit(1)
  }
  console.log('문제 없음')
}

main()
