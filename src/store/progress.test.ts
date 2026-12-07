import { beforeEach, describe, expect, it } from 'vitest'
import { newSession } from '../logic/session'
import { backupFileName, makeBackup, parseBackup } from './backup'
import { migrateProgress, pickData, STORAGE_KEY, STORAGE_VERSION, useProgress } from './progress'

/** 새로 고침 흉내: localStorage 값은 그대로 두고 메모리 상태만 비운 뒤 다시 읽는다 */
async function reload() {
  const raw = localStorage.getItem(STORAGE_KEY)!
  useProgress.setState({ activeExam: undefined, note: {}, stats: {} })
  localStorage.setItem(STORAGE_KEY, raw)
  await useProgress.persist.rehydrate()
}

beforeEach(() => {
  localStorage.clear()
  useProgress.getState().resetAll()
})

describe('실전 모드 이어 풀기 저장', () => {
  it('답·깃발·현재 위치·남은 시간이 localStorage에 저장되고 다시 읽힘', async () => {
    const st = useProgress.getState()
    st.setActiveExam(newSession('mock', ['q1', 'q2', 'q3'], 120))
    useProgress.getState().patchActiveExam({ answers: { q1: ['1'], q2: ['3'] }, flags: ['q2'], index: 2, remainingMs: 5_000_000 })

    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY)!)
    expect(saved.version).toBe(STORAGE_VERSION)
    expect(saved.state.activeExam.answers).toEqual({ q1: ['1'], q2: ['3'] })
    expect(saved.state.activeExam.remainingMs).toBe(5_000_000)

    // 새로 고침 흉내: 저장된 문자열을 그대로 둔 채 메모리 상태만 지우고 다시 읽기
    await reload()
    const ex = useProgress.getState().activeExam!
    expect(ex.index).toBe(2)
    expect(ex.flags).toEqual(['q2'])
    expect(ex.remainingMs).toBe(5_000_000)
    expect(ex.totalMs).toBe(120 * 60 * 1000)
  })
})

describe('오답노트 흐름 (새로 고침 후에도 유지)', () => {
  it('틀림 → 오답노트 → 2번 연속 맞힘 → 졸업 → 다시 읽어도 졸업 상태', async () => {
    const s = useProgress.getState()
    s.answer('q7', ['B'], false, 'single')
    expect(useProgress.getState().note.q7.wrongCount).toBe(1)
    s.answer('q7', ['A'], true, 'review')
    const ev = useProgress.getState().answer('q7', ['A'], true, 'review')
    expect(ev.graduated).toBe(true)
    await reload()
    expect(useProgress.getState().note.q7.graduatedAt).toBeTruthy()
  })
})

describe('기록 내보내기·가져오기', () => {
  it('내보낸 파일을 가져오면 XP·스트릭 날짜·오답노트·메모가 같음', () => {
    const s = useProgress.getState()
    s.answer('q1', ['A'], true, 'single', new Date('2026-12-01T10:00:00'))
    s.answer('q2', ['B'], false, 'single', new Date('2026-12-02T10:00:00'))
    s.answer('q3', ['C'], true, 'single', new Date('2026-12-03T10:00:00'))
    s.setMemo('q2', '자료 결합도가 가장 약함')
    s.setSettings({ dailyGoal: 40 })
    const before = pickData(useProgress.getState())
    const file = makeBackup(before, new Date('2026-12-03T12:00:00Z'))

    useProgress.getState().resetAll()
    expect(useProgress.getState().xpTotal).toBe(0)

    useProgress.getState().replaceAll(parseBackup(file))
    const after = pickData(useProgress.getState())
    expect(after.xpTotal).toBe(before.xpTotal)
    expect(after.days).toEqual(before.days)
    expect(after.note).toEqual(before.note)
    expect(after.stats).toEqual(before.stats)
    expect(after.memos).toEqual(before.memos)
    expect(after.settings.dailyGoal).toBe(40)
    expect(after.lastBackupAt).toBe('2026-12-03T12:00:00.000Z')
  })
  it('다른 파일은 거절', () => {
    expect(() => parseBackup('not json')).toThrow()
    expect(() => parseBackup(JSON.stringify({ app: 'other', format: 1, exportedAt: '', data: {} }))).toThrow()
    expect(() => parseBackup(JSON.stringify({ app: 'ipe-quiz', format: 99, exportedAt: '', data: {} }))).toThrow()
  })
  it('예전 형식(v0, 필드 일부 없음)도 옮겨짐', () => {
    const m = migrateProgress({ xpTotal: 120, stats: { q1: { seen: 1, correct: 1, wrong: 0, lastAt: 'x', lastCorrect: true, lastPicked: ['1'] } } }, 0)
    expect(m.xpTotal).toBe(120)
    expect(m.note).toEqual({})
    expect(m.settings.examMinutes).toBe(120)
    expect(m.settings.showOutOfScope).toBe(false)
    expect(m.settings.examDate).toBeUndefined()
  })
  it('시험일·범위 밖 설정이 저장되고 다시 읽힘', async () => {
    useProgress.getState().setSettings({ examDate: '2027-03-07', showOutOfScope: true })
    await reload()
    expect(useProgress.getState().settings.examDate).toBe('2027-03-07')
    expect(useProgress.getState().settings.showOutOfScope).toBe(true)
  })
  it('파일 이름', () => {
    expect(backupFileName(new Date(2026, 11, 3, 9, 5))).toBe('ipe-quiz-기록-20261203-0905.json')
  })
})
