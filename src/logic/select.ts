import type { QStat } from './progress'

/** 섞기 (rand를 넣으면 테스트에서 결과를 고정할 수 있다) */
export function shuffle<T>(arr: readonly T[], rand: () => number = Math.random): T[] {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

export function sample<T>(arr: readonly T[], n: number, rand: () => number = Math.random): T[] {
  return shuffle(arr, rand).slice(0, n)
}

/**
 * 한 문제씩·새 기출만 모드의 섞인 순서.
 * - 저장된 순서가 없으면: 안 푼 문제(섞음) → 푼 문제(섞음)
 * - 있으면: 그대로 쓰되, 없어진 문제는 빼고 새로 생긴 문제는 섞어서 뒤에 붙인다.
 */
export function singleOrder(ids: readonly string[], prev: readonly string[] | undefined, stats: Record<string, QStat>, rand: () => number = Math.random): string[] {
  if (!prev?.length) {
    return [...shuffle(ids.filter((id) => !stats[id]), rand), ...shuffle(ids.filter((id) => stats[id]), rand)]
  }
  const all = new Set(ids)
  const kept = prev.filter((id) => all.has(id))
  const had = new Set(kept)
  return [...kept, ...shuffle(ids.filter((id) => !had.has(id)), rand)]
}

/** 오답노트 다시 풀기 순서: first가 있으면 그 문제부터, 나머지는 섞는다 */
export function reviewOrder(ids: readonly string[], first?: string, rand: () => number = Math.random): string[] {
  if (!first || !ids.includes(first)) return shuffle(ids, rand)
  return [first, ...shuffle(ids.filter((id) => id !== first), rand)]
}
