/**
 * 진행 기록의 순수 함수 (저장소와 화면에서 같이 쓰고, 테스트하기 쉽게 상태를 받아 새 상태를 돌려준다).
 * 기록의 키는 언제나 문제 id("2026-2-17")라서 분류를 고치거나 문제가 늘어도 기존 기록이 그대로 남는다.
 */

export const XP_CORRECT = 10
export const XP_GRADUATE = 20
export const XP_DAILY_GOAL = 50
export const GRADUATE_STREAK = 2
export const COMBO_MILESTONES = [3, 5, 10] as const

export type Mode = 'exam' | 'topic' | 'theme' | 'year' | 'daily' | 'review' | 'frequent' | 'single'

export interface QStat {
  seen: number
  correct: number
  wrong: number
  lastAt: string
  lastCorrect: boolean
  lastPicked: string[]
}

export interface NoteEntry {
  addedAt: string
  /** 틀린 횟수 (모든 모드 합계) */
  wrongCount: number
  lastAt: string
  /** 내가 고른 오답 (최근 5번) */
  wrongPicks: string[][]
  /** 오답노트 다시 풀기에서 연속으로 맞힌 횟수 */
  streak: number
  /** 맞혔지만 직접 넣은 문제 */
  manual: boolean
  graduatedAt?: string
}

export interface DayStat {
  answered: number
  correct: number
  xp: number
  goalBonus: boolean
}

export interface ProgressCore {
  stats: Record<string, QStat>
  note: Record<string, NoteEntry>
  days: Record<string, DayStat>
  xpTotal: number
}

export interface AnswerEvents {
  xp: number
  graduated: boolean
  goalReached: boolean
  addedToNote: boolean
}

/** 기기 시간대 기준 날짜 키 (YYYY-MM-DD) */
export function dayKey(d: Date = new Date()): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function emptyDay(): DayStat {
  return { answered: 0, correct: 0, xp: 0, goalBonus: false }
}

export interface AnswerInput {
  qid: string
  picked: string[]
  correct: boolean
  mode: Mode
  now: Date
  dailyGoal: number
}

/** 한 문제를 풀었을 때: 통계, 오답노트, XP, 하루 목표 */
export function recordAnswer<T extends ProgressCore>(state: T, input: AnswerInput): { state: T; events: AnswerEvents } {
  const { qid, picked, correct, mode, now, dailyGoal } = input
  const iso = now.toISOString()
  const key = dayKey(now)
  const events: AnswerEvents = { xp: 0, graduated: false, goalReached: false, addedToNote: false }

  const prev = state.stats[qid]
  const stat: QStat = {
    seen: (prev?.seen ?? 0) + 1,
    correct: (prev?.correct ?? 0) + (correct ? 1 : 0),
    wrong: (prev?.wrong ?? 0) + (correct ? 0 : 1),
    lastAt: iso,
    lastCorrect: correct,
    lastPicked: [...picked],
  }

  const day = { ...(state.days[key] ?? emptyDay()) }
  if (picked.length > 0 || mode !== 'exam') day.answered += 1
  if (correct) day.correct += 1

  const note = { ...state.note }
  const entry = note[qid]
  if (!correct) {
    note[qid] = {
      addedAt: entry && !entry.graduatedAt ? entry.addedAt : iso,
      wrongCount: (entry?.wrongCount ?? 0) + 1,
      lastAt: iso,
      wrongPicks: [...(entry?.wrongPicks ?? []), [...picked]].slice(-5),
      streak: 0,
      manual: false,
    }
    events.addedToNote = !entry || !!entry.graduatedAt
  } else if (entry && !entry.graduatedAt) {
    if (mode === 'review') {
      const streak = entry.streak + 1
      if (streak >= GRADUATE_STREAK) {
        note[qid] = { ...entry, streak, lastAt: iso, graduatedAt: iso }
        events.graduated = true
        events.xp += XP_GRADUATE
      } else {
        note[qid] = { ...entry, streak, lastAt: iso }
      }
    } else {
      note[qid] = { ...entry, lastAt: iso }
    }
  }

  if (correct && mode !== 'exam') events.xp += XP_CORRECT
  if (!day.goalBonus && day.answered >= dailyGoal) {
    day.goalBonus = true
    events.goalReached = true
    events.xp += XP_DAILY_GOAL
  }
  day.xp += events.xp

  return {
    state: {
      ...state,
      stats: { ...state.stats, [qid]: stat },
      note,
      days: { ...state.days, [key]: day },
      xpTotal: state.xpTotal + events.xp,
    },
    events,
  }
}

/** 맞힌 문제도 직접 오답노트에 넣기 */
export function addToNote<T extends ProgressCore>(state: T, qid: string, now: Date): T {
  const entry = state.note[qid]
  if (entry && !entry.graduatedAt) return state
  const iso = now.toISOString()
  return {
    ...state,
    note: {
      ...state.note,
      [qid]: { addedAt: iso, wrongCount: entry?.wrongCount ?? 0, lastAt: iso, wrongPicks: entry?.wrongPicks ?? [], streak: 0, manual: true },
    },
  }
}

export function removeFromNote<T extends ProgressCore>(state: T, qid: string): T {
  if (!state.note[qid]) return state
  const note = { ...state.note }
  delete note[qid]
  return { ...state, note }
}

export function activeNoteIds(note: Record<string, NoteEntry>): string[] {
  return Object.keys(note).filter((id) => !note[id].graduatedAt)
}

export function graduatedNoteIds(note: Record<string, NoteEntry>): string[] {
  return Object.keys(note).filter((id) => !!note[id].graduatedAt)
}

/** 연속 공부 일수. 오늘 아직 안 풀었으면 어제까지의 연속 일수를 보여 준다 (오늘 풀면 이어짐). */
export function streakDays(days: Record<string, DayStat>, today: Date = new Date()): number {
  const has = (d: Date) => (days[dayKey(d)]?.answered ?? 0) > 0
  const cur = new Date(today.getFullYear(), today.getMonth(), today.getDate())
  if (!has(cur)) cur.setDate(cur.getDate() - 1)
  let n = 0
  while (has(cur)) {
    n += 1
    cur.setDate(cur.getDate() - 1)
  }
  return n
}

export function nextCombo(combo: number, correct: boolean): number {
  return correct ? combo + 1 : 0
}

/** 콤보 배지를 띄울 순간 (3, 5, 10, 그다음은 10마다) */
export function isComboMilestone(combo: number): boolean {
  return (COMBO_MILESTONES as readonly number[]).includes(combo) || (combo > 10 && combo % 10 === 0)
}

/** 순서대로 푼 결과에서 최고 콤보 */
export function bestComboOf(results: readonly boolean[]): number {
  let best = 0
  let cur = 0
  for (const r of results) {
    cur = nextCombo(cur, r)
    best = Math.max(best, cur)
  }
  return best
}
