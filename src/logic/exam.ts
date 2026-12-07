import type { ExamInfo, Question } from '../data/schema'
import { SUBJECTS } from '../data/topics'
import { shuffle } from './select'

/**
 * 합격 기준 (정보처리기사 필기): 과목마다 40점 이상(20문항 중 8개 이상) + 평균 60점 이상(80문항 중 48개 이상).
 * 한 과목이라도 40점 미만이면 과락.
 */
export const SUBJECT_MIN = 40
export const AVERAGE_MIN = 60
export const PER_SUBJECT = 20

export interface GroupScore {
  key: string
  name: string
  correct: number
  total: number
  /** 100점 만점 */
  score: number
  /** 과락 (40점 미만) */
  fail: boolean
}

export interface ExamGrade {
  groups: GroupScore[]
  correct: number
  total: number
  /** 평균 점수 (과목 점수의 평균) */
  average: number
  passed: boolean
  /** 과락 과목이 있는지 */
  cutoff: boolean
}

const round1 = (n: number) => Math.round(n * 10) / 10

/** 묶음(과목)별 점수 → 합격/불합격 */
export function gradeGroups(items: Array<{ key: string; name: string; correct: boolean }>): ExamGrade {
  const m = new Map<string, GroupScore>()
  for (const it of items) {
    const g = m.get(it.key) ?? { key: it.key, name: it.name, correct: 0, total: 0, score: 0, fail: false }
    g.total += 1
    g.correct += it.correct ? 1 : 0
    m.set(it.key, g)
  }
  const groups = [...m.values()].map((g) => {
    const score = round1((g.correct / Math.max(1, g.total)) * 100)
    return { ...g, score, fail: score < SUBJECT_MIN }
  })
  const correct = groups.reduce((n, g) => n + g.correct, 0)
  const total = groups.reduce((n, g) => n + g.total, 0)
  const average = groups.length ? round1(groups.reduce((n, g) => n + g.score, 0) / groups.length) : 0
  const cutoff = groups.some((g) => g.fail)
  return { groups, correct, total, average, passed: !cutoff && average >= AVERAGE_MIN && total > 0, cutoff }
}

/** 실전 모의고사 채점: 새 4과목 기준 */
export function gradeMock(qs: Question[], answers: Record<string, string[]>): ExamGrade {
  return gradeGroups(
    qs.map((q) => ({
      key: String(q.subject),
      name: `${q.subject}과목 ${SUBJECTS.find((s) => s.no === q.subject)?.name ?? '범위 밖'}`,
      correct: (answers[q.id] ?? [])[0] === q.answer[0],
    })),
  )
}

/** 연도별(원래 시험) 채점: 원래 과목 기준 */
export function gradePast(qs: Question[], answers: Record<string, string[]>): ExamGrade {
  return gradeGroups(
    qs.map((q) => ({
      key: String(q.oldSubjectNo ?? 0),
      name: `${q.oldSubjectNo}과목 ${q.oldSubject ?? ''}`.trim(),
      correct: (answers[q.id] ?? [])[0] === q.answer[0],
    })),
  )
}

/**
 * 실전 모의고사 문제 고르기: 과목마다 20문항씩, 1과목부터 차례로 (과목 안에서는 무작위).
 * 같은 문제(다른 회차 중복)는 한 번만. 안 푼 문제를 먼저 고른다.
 * 과목 문제가 20개보다 적으면 있는 만큼만.
 */
export function pickMock(pool: Question[], seen: (id: string) => boolean, rand: () => number = Math.random): string[] {
  const out: string[] = []
  const used = new Set<string>()
  for (const s of SUBJECTS) {
    const cands = shuffle(pool.filter((q) => q.subject === s.no && !q.outOfScope), rand)
    const ordered = [...cands.filter((q) => !seen(q.id)), ...cands.filter((q) => seen(q.id))]
    let n = 0
    for (const q of ordered) {
      if (n >= PER_SUBJECT) break
      if (q.dupIds.some((d) => used.has(d))) continue
      used.add(q.id)
      out.push(q.id)
      n++
    }
  }
  return out
}

/** 한 회차 원래 시험 순서의 문제 id (데이터에 들어간 것만) */
export function pastIds(exam: ExamInfo, questions: Question[]): string[] {
  return questions.filter((q) => q.exam?.id === exam.id).sort((a, b) => (a.exam?.no ?? 0) - (b.exam?.no ?? 0)).map((q) => q.id)
}

/** 원래 시험 시간: 100문항(5과목)은 150분, 그 밖은 문제당 1.5분 */
export function pastMinutes(total: number): number {
  return total >= 100 ? 150 : Math.round(total * 1.5)
}
