import type { SessionRecord } from '../store/progress'

export interface Accuracy {
  key: string
  correct: number
  total: number
  rate: number
}

/** 묶음별 정답률. 약한 분야가 위로 */
export function accuracyBy(items: Array<{ keys: string[]; correct: boolean }>): Accuracy[] {
  const m = new Map<string, { c: number; t: number }>()
  for (const it of items) {
    for (const k of it.keys) {
      const v = m.get(k) ?? { c: 0, t: 0 }
      v.t += 1
      v.c += it.correct ? 1 : 0
      m.set(k, v)
    }
  }
  return [...m.entries()]
    .map(([key, v]) => ({ key, correct: v.c, total: v.t, rate: v.c / v.t }))
    .sort((a, b) => a.rate - b.rate || b.total - a.total)
}

/** "2026-2" → "2026년 2회" */
export function examTitle(id: string, round?: string): string {
  const m = /^m(\d+)$/.exec(id)
  if (m) return `모의고사 ${m[1]}회`
  const [y, r] = id.split('-')
  return `${y}년 ${round ?? (r === '12' ? '1·2' : r)}회`
}

export function sessionTitle(r: Pick<SessionRecord, 'kind' | 'examId'>): string {
  return r.kind === 'past' && r.examId ? examTitle(r.examId) : '실전 모의고사'
}
