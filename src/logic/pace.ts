/**
 * 실전 모의고사 시간 배분.
 * - 정보처리기사 필기: 80문항 · 2시간(120분) → 문제당 1.5분
 * - 목표: 마지막 20분은 깃발 문제 다시 보기용으로 남기고, 그 전(100분)에 1회독 끝
 */
export const EXAM_MINUTES_DEFAULT = 120
export const REVIEW_BUFFER_MIN = 20
export const WARN_AT_MIN = [30, 10] as const

export interface PacePlan {
  /** 문제당 시간(분, 소수 첫째 자리) */
  perQuestionMin: number
  /** 1회독 목표 시간(분) */
  firstPassMin: number
  reviewMin: number
}

export function pacePlan(totalMin: number, questions: number): PacePlan {
  const reviewMin = totalMin > REVIEW_BUFFER_MIN * 3 ? REVIEW_BUFFER_MIN : Math.round(totalMin / 4)
  const firstPassMin = totalMin - reviewMin
  return { perQuestionMin: Math.round((totalMin / Math.max(1, questions)) * 10) / 10, firstPassMin, reviewMin }
}

export type PaceState = 'good' | 'hurry' | 'early'

/** 지금 푼 문제 수에 비해 시간이 빠른지 느린지 (1회독 목표 속도 기준, 2문제까지는 여유) */
export function paceStatus(elapsedMs: number, answered: number, totalMs: number, questions: number): { state: PaceState; label: string; expected: number } {
  const plan = pacePlan(totalMs / 60000, questions)
  const perQMs = (plan.firstPassMin * 60000) / Math.max(1, questions)
  const expected = Math.min(questions, Math.floor(elapsedMs / perQMs))
  if (elapsedMs < 3 * 60000 && answered < 2) return { state: 'early', label: `문제당 약 ${plan.perQuestionMin}분 페이스로`, expected }
  if (answered >= expected - 2) return { state: 'good', label: '페이스 좋아요', expected }
  return { state: 'hurry', label: '조금 서둘러요', expected }
}

/** 이번 틱에 새로 넘은 경고 시점(분). 이미 알린 시점은 빼고, 시험 시간이 그보다 짧으면 알리지 않는다. */
export function dueWarnings(remainingMs: number, totalMs: number, warned: readonly number[]): number[] {
  return WARN_AT_MIN.filter((m) => totalMs > m * 60000 && remainingMs <= m * 60000 && !warned.includes(m))
}
