import { describe, expect, it } from 'vitest'
import { dupKey, normalizeText } from '../data/normalize'
import { ENCOURAGE, pickPhrase, PRAISE } from './phrases'
import { reviewOrder } from './select'
import { circ, SUBJECTS, topicByKey, TOPICS, topicsOfSubject } from '../data/topics'
import { findHighlights, splitMarks } from './keywords'
import { searchQuestions } from './search'
import { examTitle, sessionTitle } from './stats'
import { gradeGroups, pickMock, PER_SUBJECT } from './exam'
import { daysUntil, makeDaily, subjectRisk } from './pools'
import type { Question } from '../data/schema'

/** 테스트용 문제 */
const mk = (id: string, subject: number, extra: Partial<Question> = {}) =>
  ({ id, subject, topic: 's1-req', outOfScope: false, dupIds: [id], seenIn: [id.replace(/-\d+$/, '')], stem: `문제 ${id}`, choices: [], explanation: { correct: [], wrong: {}, notes: [] }, ...extra }) as unknown as Question

describe('문구', () => {
  it('칭찬·격려 문구가 10개 이상이고 연달아 같은 문구가 나오지 않음', () => {
    expect(PRAISE.length).toBeGreaterThanOrEqual(10)
    expect(ENCOURAGE.length).toBeGreaterThanOrEqual(10)
    let last: string | undefined
    for (let i = 0; i < 200; i++) {
      const p = pickPhrase(PRAISE, last)
      expect(p).not.toBe(last)
      last = p
    }
  })
})

describe('2027 출제기준 과목·유형', () => {
  it('4과목, 주요항목 수 9·5·3·3', () => {
    expect(SUBJECTS.map((s) => s.name)).toEqual(['소프트웨어 개발', '데이터베이스 구축', '프로그래밍 언어 활용', '정보시스템 구축관리'])
    expect([1, 2, 3, 4].map((n) => topicsOfSubject(n).length)).toEqual([9, 5, 3, 3])
  })
  it('유형 key는 겹치지 않고, 범위 밖 유형은 x-로 시작하고 과목 0', () => {
    expect(new Set(TOPICS.map((t) => t.key)).size).toBe(TOPICS.length)
    for (const t of TOPICS) expect(t.key.startsWith('x-')).toBe(t.subject === 0)
    expect(topicByKey('s1-method')?.name).toBe('소프트웨어개발 방법론 활용')
  })
  it('보기 번호는 ①~④', () => {
    expect(['1', '2', '3', '4'].map(circ).join('')).toBe('①②③④')
  })
})

describe('합격 판정', () => {
  const items = (scores: number[]) => scores.flatMap((ok, s) => Array.from({ length: 20 }, (_, i) => ({ key: String(s + 1), name: `${s + 1}과목`, correct: i < ok })))
  it('과목마다 8개 이상 + 평균 60점 이상이면 합격', () => {
    const g = gradeGroups(items([12, 12, 12, 12]))
    expect(g.average).toBe(60)
    expect(g.passed).toBe(true)
  })
  it('한 과목이라도 7개 이하면 과락 (평균이 높아도 불합격)', () => {
    const g = gradeGroups(items([20, 20, 20, 7]))
    expect(g.groups[3].fail).toBe(true)
    expect(g.cutoff).toBe(true)
    expect(g.passed).toBe(false)
  })
  it('과락은 없어도 평균 60점 미만이면 불합격', () => {
    const g = gradeGroups(items([8, 8, 8, 8]))
    expect(g.cutoff).toBe(false)
    expect(g.passed).toBe(false)
  })
})

describe('실전 모의고사 문제 고르기', () => {
  const pool = [1, 2, 3, 4].flatMap((s) => Array.from({ length: 30 }, (_, i) => mk(`2025-${s}-${i + 1}`, s)))
  it('과목마다 20문항, 1과목부터 차례로', () => {
    const ids = pickMock(pool, () => false)
    expect(ids).toHaveLength(80)
    const subj = ids.map((id) => pool.find((q) => q.id === id)!.subject)
    expect(subj.slice(0, PER_SUBJECT).every((s) => s === 1)).toBe(true)
    expect(subj.slice(60).every((s) => s === 4)).toBe(true)
  })
  it('범위 밖 문제는 빼고, 같은 문제(중복 묶음)는 한 번만, 안 푼 문제 먼저', () => {
    const p = [mk('a-1', 1, { dupIds: ['a-1', 'b-1'] }), mk('b-1', 1, { dupIds: ['a-1', 'b-1'] }), mk('c-1', 1, { outOfScope: true }), mk('d-1', 1)]
    const ids = pickMock(p, (id) => id === 'd-1')
    expect(ids.filter((id) => id === 'a-1' || id === 'b-1')).toHaveLength(1)
    expect(ids).not.toContain('c-1')
    expect(ids[ids.length - 1]).toBe('d-1')
  })
})

describe('하루 N문항', () => {
  it('오답노트 일부 + 안 푼 문제로 N개', () => {
    const pool = Array.from({ length: 30 }, (_, i) => mk(`2025-1-${i + 1}`, 1))
    const note = { '2025-1-1': { addedAt: 'a', wrongCount: 1, lastAt: 'a', wrongPicks: [], streak: 0, manual: false } }
    const ids = makeDaily(pool, { stats: {}, note }, 10)
    expect(ids).toHaveLength(10)
    expect(ids[0]).toBe('2025-1-1')
    expect(new Set(ids).size).toBe(10)
  })
})

describe('홈', () => {
  it('D-day 계산', () => {
    expect(daysUntil('2027-03-01', new Date(2027, 1, 27))).toBe(2)
    expect(daysUntil('2027-03-01', new Date(2027, 2, 1))).toBe(0)
    expect(daysUntil('2027-03-01', new Date(2027, 2, 3))).toBe(-2)
  })
  it('과락 위험: 5번 이상 풀었고 40% 미만', () => {
    expect(subjectRisk(30, 10)).toBe('risk')
    expect(subjectRisk(30, 3)).toBe('none')
    expect(subjectRisk(50, 10)).toBe('warn')
    expect(subjectRisk(80, 10)).toBe('ok')
  })
})

describe('키워드 형광펜', () => {
  const q = { answer: ['2'], keys: { line: "'자료 요소' 나오면 → 자료 결합도", stem: ['자료 요소'], choices: { '1': ['내용 결합도'], '2': ['자료 결합도'] } } }
  it('정답 보기는 노란색, 오답 보기는 빨간색', () => {
    const h = findHighlights(q)
    expect(h.choices['2']).toEqual({ keys: ['자료 결합도'], tone: 'hl' })
    expect(h.choices['1']).toEqual({ keys: ['내용 결합도'], tone: 'bad' })
    expect(h.answerKeys).toEqual(['자료 결합도'])
  })
  it('글을 칠할 조각으로 나눔 (긴 키워드 먼저)', () => {
    expect(splitMarks('스탬프 결합도로', ['결합도', '스탬프 결합도'])).toEqual([
      { text: '스탬프 결합도', mark: 'hl' },
      { text: '로', mark: null },
    ])
  })
})

describe('문제 순서', () => {
  it('오답노트: 고른 문제부터, 나머지는 섞임', () => {
    const order = reviewOrder(['a', 'b', 'c', 'd'], 'c')
    expect(order[0]).toBe('c')
    expect([...order].sort()).toEqual(['a', 'b', 'c', 'd'])
  })
})

describe('문장 다듬기·같은 문제 열쇠', () => {
  it('빈칸·전각 기호', () => {
    expect(normalizeText('UPDATE  회원 \n SET 전화번호＝1')).toBe('UPDATE 회원 SET 전화번호=1')
  })
  it('빈칸·문장부호·보기 순서가 달라도 같은 열쇠', () => {
    expect(dupKey('결합도가 약한 것은?', ['A', 'B'])).toBe(dupKey('결합도가  약한 것은 ?', ['B', 'A.']))
  })
})

describe('검색', () => {
  const list = [
    mk('2026-2-10', 1, { stem: '결합도의 종류', exam: { id: '2026-2', year: 2026, round: '2', no: 10 } }),
    mk('2026-2-49', 2, { topic: 's2-sqla', stem: 'SQL문에서 빈칸', exam: { id: '2026-2', year: 2026, round: '2', no: 49 } }),
  ]
  it('id·회차 번호로', () => {
    expect(searchQuestions(list, '2026-2-49').map((x) => x.id)).toEqual(['2026-2-49'])
    expect(searchQuestions(list, '2026년 2회 10번').map((x) => x.id)).toEqual(['2026-2-10'])
  })
  it('낱말·유형 이름으로', () => {
    expect(searchQuestions(list, '결합도').map((x) => x.id)).toEqual(['2026-2-10'])
    expect(searchQuestions(list, 'SQL 응용').map((x) => x.id)).toEqual(['2026-2-49'])
  })
})

describe('제목', () => {
  it('세션·회차 제목', () => {
    expect(sessionTitle({ kind: 'mock' })).toBe('실전 모의고사')
    expect(sessionTitle({ kind: 'past', examId: '2026-2' })).toBe('2026년 2회')
    expect(sessionTitle({ kind: 'past', examId: 'm1' })).toBe('모의고사 1회')
    expect(examTitle('2020-12')).toBe('2020년 1·2회')
  })
})
