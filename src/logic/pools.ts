import { useMemo } from 'react'
import { useBank } from '../data/bank'
import type { Question } from '../data/schema'
import { visible } from '../data/topics'
import { useShowOut, type ProgressData } from '../store/progress'
import { activeNoteIds } from './progress'
import { SUBJECT_MIN } from './exam'
import { shuffle } from './select'

/** 설정에 맞게 보이는 문제 (2027 범위 밖은 기본으로 숨김) */
export function usePool(): Question[] {
  const questions = useBank((s) => s.bank?.questions)
  const showOut = useShowOut()
  return useMemo(() => (questions ?? []).filter((q) => visible(q, showOut)), [questions, showOut])
}

/** 문제 묶음의 내 정답률 (푼 횟수 기준) */
export function accuracyOf(qs: Question[], stats: ProgressData['stats']): { acc: number | null; seen: number; unseen: number } {
  let tries = 0
  let ok = 0
  let seen = 0
  for (const q of qs) {
    const st = stats[q.id]
    if (!st) continue
    seen++
    tries += st.seen
    ok += st.correct
  }
  return { acc: tries ? Math.round((ok / tries) * 100) : null, seen, unseen: qs.length - seen }
}

/** 같은 문제 묶음마다 하나(가장 최근 회차)만 */
export function frequentList(pool: Question[], min = 2): Question[] {
  const seen = new Set<string>()
  const out: Question[] = []
  for (const q of [...pool].sort((a, b) => b.seenIn.length - a.seenIn.length || (b.exam?.year ?? 0) - (a.exam?.year ?? 0))) {
    if (q.seenIn.length < min || q.dupIds.some((d) => seen.has(d))) continue
    q.dupIds.forEach((d) => seen.add(d))
    out.push(q)
  }
  return out
}

/**
 * 오늘의 문제: 오답노트(최대 1/4) → 안 푼 문제 → 정답률 낮은 문제 순으로 N개. 날짜마다 한 번 만들어 저장한다.
 */
export function makeDaily(pool: Question[], p: Pick<ProgressData, 'stats' | 'note'>, n: number, rand: () => number = Math.random): string[] {
  const ids = new Set(pool.map((q) => q.id))
  const notes = shuffle(activeNoteIds(p.note).filter((id) => ids.has(id)), rand).slice(0, Math.ceil(n / 4))
  const used = new Set(notes)
  const unseen = shuffle(pool.filter((q) => !p.stats[q.id] && !used.has(q.id)), rand)
  const weak = pool
    .filter((q) => p.stats[q.id] && !used.has(q.id))
    .sort((a, b) => p.stats[a.id].correct / p.stats[a.id].seen - p.stats[b.id].correct / p.stats[b.id].seen)
  const out = [...notes]
  for (const q of [...unseen, ...weak]) {
    if (out.length >= n) break
    out.push(q.id)
  }
  return out
}

/** 시험일까지 남은 날 (오늘이 시험일이면 0, 지났으면 음수) */
export function daysUntil(date: string, now: Date = new Date()): number {
  const [y, m, d] = date.split('-').map(Number)
  const target = Date.UTC(y, m - 1, d)
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())
  return Math.round((target - today) / 86400000)
}

/** 과목별 정답률과 과락 위험 (5번 이상 푼 과목만 판단) */
export function subjectRisk(acc: number | null, tries: number): 'risk' | 'warn' | 'ok' | 'none' {
  if (acc === null || tries < 5) return 'none'
  if (acc < SUBJECT_MIN) return 'risk'
  if (acc < 60) return 'warn'
  return 'ok'
}

