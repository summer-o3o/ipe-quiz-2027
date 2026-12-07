import { describe, expect, it } from 'vitest'
import {
  activeNoteIds,
  addToNote,
  bestComboOf,
  dayKey,
  graduatedNoteIds,
  isComboMilestone,
  nextCombo,
  recordAnswer,
  streakDays,
  XP_CORRECT,
  XP_DAILY_GOAL,
  XP_GRADUATE,
  type ProgressCore,
} from './progress'

const empty = (): ProgressCore => ({ stats: {}, note: {}, days: {}, xpTotal: 0 })
const at = (iso: string) => new Date(iso)
const ans = (s: ProgressCore, qid: string, correct: boolean, mode: 'single' | 'review' | 'exam' | 'topic', when = '2026-12-03T10:00:00', goal = 30) =>
  recordAnswer(s, { qid, picked: correct ? ['A'] : ['B'], correct, mode, now: at(when), dailyGoal: goal })

describe('오답노트', () => {
  it('어느 모드든 틀리면 자동으로 들어가고, 틀린 횟수·날짜·고른 오답을 저장', () => {
    let s = empty()
    let r = ans(s, 'q1', false, 'exam')
    s = r.state
    expect(r.events.addedToNote).toBe(true)
    expect(s.note.q1.wrongCount).toBe(1)
    expect(s.note.q1.wrongPicks).toEqual([['B']])
    r = ans(s, 'q1', false, 'single', '2026-12-04T09:00:00')
    s = r.state
    expect(r.events.addedToNote).toBe(false)
    expect(s.note.q1.wrongCount).toBe(2)
    expect(s.note.q1.lastAt).toBe(at('2026-12-04T09:00:00').toISOString())
  })
  it('맞힌 문제도 직접 넣을 수 있음', () => {
    const s = addToNote(empty(), 'q9', at('2026-12-03T10:00:00'))
    expect(s.note.q9.manual).toBe(true)
    expect(activeNoteIds(s.note)).toEqual(['q9'])
  })
  it('오답노트 다시 풀기에서 2번 연속 맞히면 졸업 (+20 XP)', () => {
    let s = ans(empty(), 'q1', false, 'single').state
    let r = ans(s, 'q1', true, 'review')
    s = r.state
    expect(s.note.q1.streak).toBe(1)
    expect(r.events.graduated).toBe(false)
    r = ans(s, 'q1', true, 'review')
    s = r.state
    expect(r.events.graduated).toBe(true)
    expect(r.events.xp).toBe(XP_CORRECT + XP_GRADUATE)
    expect(graduatedNoteIds(s.note)).toEqual(['q1'])
    expect(activeNoteIds(s.note)).toEqual([])
  })
  it('연속이 끊기면 다시 0부터', () => {
    let s = ans(empty(), 'q1', false, 'single').state
    s = ans(s, 'q1', true, 'review').state
    s = ans(s, 'q1', false, 'review').state
    expect(s.note.q1.streak).toBe(0)
    s = ans(s, 'q1', true, 'review').state
    expect(s.note.q1.graduatedAt).toBeUndefined()
  })
  it('다른 모드에서 맞히는 건 졸업 횟수에 들어가지 않음', () => {
    let s = ans(empty(), 'q1', false, 'single').state
    s = ans(s, 'q1', true, 'single').state
    s = ans(s, 'q1', true, 'topic').state
    expect(s.note.q1.streak).toBe(0)
  })
  it('졸업한 문제를 다시 틀리면 오답노트로 돌아옴', () => {
    let s = ans(empty(), 'q1', false, 'single').state
    s = ans(s, 'q1', true, 'review').state
    s = ans(s, 'q1', true, 'review').state
    const r = ans(s, 'q1', false, 'single')
    expect(r.events.addedToNote).toBe(true)
    expect(activeNoteIds(r.state.note)).toEqual(['q1'])
  })
})

describe('XP', () => {
  it('정답 +10, 실전 모드는 XP 없음', () => {
    expect(ans(empty(), 'q1', true, 'single').events.xp).toBe(10)
    expect(ans(empty(), 'q1', true, 'exam').events.xp).toBe(0)
    expect(ans(empty(), 'q1', false, 'single').events.xp).toBe(0)
  })
  it('하루 목표를 채우면 한 번만 +50', () => {
    let s = empty()
    let bonusCount = 0
    for (let i = 0; i < 4; i++) {
      const r = ans(s, `q${i}`, true, 'single', '2026-12-03T10:00:00', 3)
      s = r.state
      if (r.events.goalReached) bonusCount++
    }
    expect(bonusCount).toBe(1)
    expect(s.xpTotal).toBe(4 * XP_CORRECT + XP_DAILY_GOAL)
    expect(s.days['2026-12-03'].xp).toBe(s.xpTotal)
  })
})

describe('콤보', () => {
  it('맞히면 +1, 틀리면 0', () => {
    expect(nextCombo(2, true)).toBe(3)
    expect(nextCombo(7, false)).toBe(0)
  })
  it('3·5·10에서 배지, 그 뒤 10마다', () => {
    expect([1, 2, 3, 4, 5, 9, 10, 15, 20].filter(isComboMilestone)).toEqual([3, 5, 10, 20])
  })
  it('최고 콤보', () => {
    expect(bestComboOf([true, true, false, true, true, true, false])).toBe(3)
    expect(bestComboOf([])).toBe(0)
  })
})

describe('스트릭(연속 공부 일수)', () => {
  const day = (d: string) => ({ [d]: { answered: 1, correct: 1, xp: 0, goalBonus: false } })
  it('오늘까지 연속', () => {
    const days = { ...day('2026-12-01'), ...day('2026-12-02'), ...day('2026-12-03') }
    expect(streakDays(days, at('2026-12-03T20:00:00'))).toBe(3)
  })
  it('오늘 아직 안 풀었으면 어제까지의 연속을 보여 줌', () => {
    const days = { ...day('2026-12-01'), ...day('2026-12-02') }
    expect(streakDays(days, at('2026-12-03T08:00:00'))).toBe(2)
  })
  it('하루 빠지면 끊김', () => {
    const days = { ...day('2026-11-30'), ...day('2026-12-02'), ...day('2026-12-03') }
    expect(streakDays(days, at('2026-12-03T08:00:00'))).toBe(2)
    expect(streakDays({}, at('2026-12-03T08:00:00'))).toBe(0)
  })
  it('날짜 키는 기기 시간대 기준', () => {
    expect(dayKey(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05')
  })
})
