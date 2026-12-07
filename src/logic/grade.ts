/** 채점. 정답이 여러 개인 문제는 정답을 전부, 정확히 골라야 맞은 것으로 친다. */
export interface GradeResult {
  correct: boolean
  /** 맞힌 정답 (골랐고 정답) */
  hits: string[]
  /** 놓친 정답 (정답인데 안 고름) */
  missed: string[]
  /** 잘못 고른 보기 (골랐는데 정답 아님) */
  wrongPicks: string[]
}

export function grade(answer: readonly string[], picked: readonly string[]): GradeResult {
  const ans = new Set(answer)
  const pick = new Set(picked)
  const hits = [...pick].filter((p) => ans.has(p)).sort()
  const missed = [...ans].filter((a) => !pick.has(a)).sort()
  const wrongPicks = [...pick].filter((p) => !ans.has(p)).sort()
  return { correct: missed.length === 0 && wrongPicks.length === 0, hits, missed, wrongPicks }
}

export type ChoiceMark = 'none' | 'selected' | 'correct' | 'wrong' | 'missed' | 'answer'

/**
 * 확인 뒤 보기 하나의 표시 상태.
 * - correct: 내가 고른 정답 (초록 배경 + ✓)
 * - wrong:   내가 고른 오답 (빨강 배경 + ✕)
 * - missed:  정답인데 안 고름. 정답이 여러 개인 문제에서 일부만 맞혔을 때 (초록 점선 테두리 + "놓친 정답")
 * - answer:  틀렸을 때 보여 주는 진짜 정답 (초록 테두리 + ✓)
 */
export function markFor(label: string, answer: readonly string[], picked: readonly string[], checked: boolean): ChoiceMark {
  const isPicked = picked.includes(label)
  if (!checked) return isPicked ? 'selected' : 'none'
  const isAnswer = answer.includes(label)
  if (isPicked && isAnswer) return 'correct'
  if (isPicked && !isAnswer) return 'wrong'
  if (!isPicked && isAnswer) return answer.length > 1 && picked.some((p) => answer.includes(p)) ? 'missed' : 'answer'
  return 'none'
}

/** 고른 보기 토글. 정답 수(pick)가 1이면 바꿔 고르기, 여러 개면 최대 pick개까지 */
export function togglePick(picked: readonly string[], label: string, pick: number): string[] {
  if (picked.includes(label)) return picked.filter((p) => p !== label)
  if (pick === 1) return [label]
  if (picked.length >= pick) return [...picked]
  return [...picked, label].sort()
}
