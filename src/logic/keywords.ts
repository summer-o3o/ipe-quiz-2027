import type { Question } from '../data/schema'

/**
 * 키워드 형광펜. 문제마다 직접 고른 키워드(q.keys)를 칠한다.
 * - 문제 글의 조건 키워드, 정답 보기의 답 키워드 → 노란 형광펜(hl)
 * - 오답 보기의 키워드(문제 조건과 안 맞는 부분) → 빨간 형광펜(bad)
 */
export type Tone = 'hl' | 'bad'

export interface Highlights {
  /** 문제 글에 칠할 키워드 */
  stem: string[]
  /** 보기(라벨별)에 칠할 키워드와 색 */
  choices: Record<string, { keys: string[]; tone: Tone }>
  /** "문제 키워드 → 정답 키워드" 한 줄 요약 */
  line?: string
  /** 정답 보기 키워드 전부 (요약 줄에 칠할 때 씀) */
  answerKeys: string[]
}

export function findHighlights(q: Pick<Question, 'answer' | 'keys'>): Highlights {
  const k = q.keys
  if (!k) return { stem: [], choices: {}, answerKeys: [] }
  const choices: Highlights['choices'] = {}
  const answerKeys: string[] = []
  for (const [label, keys] of Object.entries(k.choices)) {
    const right = q.answer.includes(label)
    choices[label] = { keys, tone: right ? 'hl' : 'bad' }
    if (right) answerKeys.push(...keys)
  }
  return { stem: k.stem, choices, line: k.line, answerKeys }
}

/** "**용어**(뜻)" 표기를 굵은 글씨 조각으로 나눈다 */
export function splitBold(text: string): { text: string; bold: boolean }[] {
  return text
    .split(/\*\*(.+?)\*\*/g)
    .map((t, i) => ({ text: t, bold: i % 2 === 1 }))
    .filter((p) => p.text !== '')
}

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** text를 키워드 기준으로 조각낸다. marks는 노란색, bad는 빨간색 (같은 글이면 노란색 우선) */
export function splitMarks(
  text: string,
  marks: readonly string[],
  bad: readonly string[] = [],
): { text: string; mark: Tone | null }[] {
  const hl = new Set(marks.filter(Boolean))
  const keys = [...new Set([...hl, ...bad.filter(Boolean)])].sort((a, b) => b.length - a.length)
  if (!keys.length) return [{ text, mark: null }]
  const re = new RegExp(`(${keys.map(esc).join('|')})`, 'g')
  return text
    .split(re)
    .filter((s) => s !== '')
    .map((s) => ({ text: s, mark: hl.has(s) ? 'hl' : keys.includes(s) ? 'bad' : null }))
}
