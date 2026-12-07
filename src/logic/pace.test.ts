import { describe, expect, it } from 'vitest'
import { dueWarnings, pacePlan, paceStatus } from './pace'

const min = (m: number) => m * 60000

describe('시간 배분', () => {
  it('120분 80문제: 문제당 1.5분, 1회독 100분 + 다시 보기 20분', () => {
    expect(pacePlan(120, 80)).toEqual({ perQuestionMin: 1.5, firstPassMin: 100, reviewMin: 20 })
  })
  it('페이스: 50분에 30문제 풀었으면 좋음(목표 32문제, 2문제 여유), 20문제면 서둘러요', () => {
    expect(paceStatus(min(50), 30, min(130), 65).state).toBe('good')
    expect(paceStatus(min(50), 20, min(130), 65).state).toBe('hurry')
    expect(paceStatus(min(50), 20, min(130), 65).label).toBe('조금 서둘러요')
  })
  it('시작 직후는 판단하지 않음', () => {
    expect(paceStatus(min(1), 0, min(130), 65).state).toBe('early')
  })
  it('남은 시간 경고는 30분·10분에 한 번씩', () => {
    expect(dueWarnings(min(31), min(130), [])).toEqual([])
    expect(dueWarnings(min(30), min(130), [])).toEqual([30])
    expect(dueWarnings(min(29), min(130), [30])).toEqual([])
    expect(dueWarnings(min(9), min(130), [30])).toEqual([10])
    // 새로 고침 뒤 이미 10분 아래면 30분 경고는 건너뛰지 않고 둘 다 남은 것만
    expect(dueWarnings(min(9), min(130), [])).toEqual([30, 10])
    // 시험 시간이 20분이면 30분 경고는 없음
    expect(dueWarnings(min(9), min(20), [])).toEqual([10])
  })
})
