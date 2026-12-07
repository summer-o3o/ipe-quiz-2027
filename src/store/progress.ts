import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import {
  addToNote,
  dayKey,
  recordAnswer,
  removeFromNote,
  type AnswerEvents,
  type DayStat,
  type Mode,
  type NoteEntry,
  type QStat,
} from '../logic/progress'
import { EXAM_MINUTES_DEFAULT } from '../logic/pace'

/**
 * 저장 형식 버전. 형식을 바꾸면 숫자를 올리고 migrateProgress에 옛 형식 → 새 형식 변환을 추가한다.
 * 기록의 키는 언제나 문제 id("2026-2-17")라서 과목·유형 분류를 고쳐도 기록이 이어진다.
 */
export const STORAGE_VERSION = 1
export const STORAGE_KEY = 'ipe-quiz/progress'

export type Theme = 'system' | 'light' | 'dark'

export interface Settings {
  /** 시험일 (YYYY-MM-DD). 비우면 D-day를 안 보여 준다 */
  examDate?: string
  /** 실전 모의고사 시간 (분). 실제 필기 2시간 */
  examMinutes: number
  /** 하루 N문항 */
  dailyGoal: number
  /** 2027 범위 밖 문제도 보이기 */
  showOutOfScope: boolean
  /** 실전 모의고사를 2020년 이후 문제에서만 낼지 */
  mockRecentOnly: boolean
  sound: boolean
  vibration: boolean
  theme: Theme
}

export const DEFAULT_SETTINGS: Settings = {
  examMinutes: EXAM_MINUTES_DEFAULT,
  dailyGoal: 20,
  showOutOfScope: false,
  mockRecentOnly: true,
  sound: false,
  vibration: false,
  theme: 'system',
}

/** mock: 실전 모의고사(새 4과목 80문항), past: 연도별 원래 시험 그대로 */
export type SessionKind = 'mock' | 'past'

/** 진행 중인 시험. 앱을 닫아도 이어 풀 수 있게 저장한다. */
export interface ActiveSession {
  kind: SessionKind
  /** past: 회차 id */
  examId?: string
  qids: string[]
  answers: Record<string, string[]>
  flags: string[]
  index: number
  startedAt: string
  warned?: number[]
  remainingMs: number
  totalMs: number
  elapsedMs: number
}

export interface SessionRecord {
  id: string
  kind: SessionKind
  examId?: string
  startedAt: string
  finishedAt: string
  durationMs: number
  qids: string[]
  answers: Record<string, string[]>
  correct: number
  total: number
  /** 0~100 (평균 점수) */
  score: number
  passed: boolean
  noteAdded: number
}

export interface DailyState {
  date: string
  ids: string[]
}

export interface ProgressData {
  stats: Record<string, QStat>
  note: Record<string, NoteEntry>
  memos: Record<string, string>
  days: Record<string, DayStat>
  xpTotal: number
  sessions: SessionRecord[]
  activeExam?: ActiveSession
  daily?: DailyState
  settings: Settings
  lastBackupAt?: string
  seenDataVersion?: string
  seenQuestionCount?: number
}

export const emptyProgress = (): ProgressData => ({
  stats: {},
  note: {},
  memos: {},
  days: {},
  xpTotal: 0,
  sessions: [],
  settings: { ...DEFAULT_SETTINGS },
})

/** 예전 저장 형식을 지금 형식으로 옮긴다. 모르는 값은 기본값으로 채운다. 기록은 지우지 않는다. */
export function migrateProgress(persisted: unknown, _fromVersion: number): ProgressData {
  const base = emptyProgress()
  if (!persisted || typeof persisted !== 'object') return base
  const p = persisted as Partial<ProgressData>
  // 다음에 형식을 바꾸면 여기에 `if (fromVersion < 2) { ... }` 변환을 추가한다.
  return {
    ...base,
    ...p,
    settings: { ...DEFAULT_SETTINGS, ...(p.settings ?? {}) },
    stats: p.stats ?? {},
    note: p.note ?? {},
    memos: p.memos ?? {},
    days: p.days ?? {},
    sessions: p.sessions ?? [],
    xpTotal: p.xpTotal ?? 0,
  }
}

interface Actions {
  answer: (qid: string, picked: string[], correct: boolean, mode: Mode, now?: Date) => AnswerEvents
  addNote: (qid: string) => void
  removeNote: (qid: string) => void
  setMemo: (qid: string, memo: string) => void
  setSettings: (patch: Partial<Settings>) => void
  setActiveExam: (s: ActiveSession | undefined) => void
  patchActiveExam: (patch: Partial<ActiveSession>) => void
  addSession: (r: SessionRecord) => void
  setDaily: (d: DailyState) => void
  markBackup: (iso: string) => void
  markDataSeen: (version: string, count: number) => void
  replaceAll: (data: ProgressData) => void
  resetAll: () => void
}

export type ProgressStore = ProgressData & Actions

export const useProgress = create<ProgressStore>()(
  persist(
    (set, get) => ({
      ...emptyProgress(),
      answer: (qid, picked, correct, mode, now = new Date()) => {
        const s = get()
        const { state, events } = recordAnswer(s, { qid, picked, correct, mode, now, dailyGoal: s.settings.dailyGoal })
        set({ stats: state.stats, note: state.note, days: state.days, xpTotal: state.xpTotal })
        return events
      },
      addNote: (qid) => set((s) => ({ note: addToNote(s, qid, new Date()).note })),
      removeNote: (qid) => set((s) => ({ note: removeFromNote(s, qid).note })),
      setMemo: (qid, memo) =>
        set((s) => {
          const memos = { ...s.memos }
          if (memo.trim()) memos[qid] = memo.slice(0, 200)
          else delete memos[qid]
          return { memos }
        }),
      setSettings: (patch) => set((s) => ({ settings: { ...s.settings, ...patch } })),
      setActiveExam: (activeExam) => set({ activeExam }),
      patchActiveExam: (patch) => set((s) => (s.activeExam ? { activeExam: { ...s.activeExam, ...patch } } : {})),
      addSession: (r) => set((s) => ({ sessions: [...s.sessions, r] })),
      setDaily: (daily) => set({ daily }),
      markBackup: (lastBackupAt) => set({ lastBackupAt }),
      markDataSeen: (seenDataVersion, seenQuestionCount) => set({ seenDataVersion, seenQuestionCount }),
      replaceAll: (data) => set({ ...emptyProgress(), ...migrateProgress(data, STORAGE_VERSION) }),
      resetAll: () => set({ ...emptyProgress() }),
    }),
    {
      name: STORAGE_KEY,
      version: STORAGE_VERSION,
      storage: createJSONStorage(() => localStorage),
      migrate: (persisted, version) => migrateProgress(persisted, version),
      partialize: (s) => pickData(s),
      merge: (persisted, current) => ({ ...current, ...migrateProgress(persisted, STORAGE_VERSION) }),
    },
  ),
)

/** 저장소에서 함수(액션)를 빼고 데이터만 */
export function pickData(s: ProgressData): ProgressData {
  return {
    stats: s.stats,
    note: s.note,
    memos: s.memos,
    days: s.days,
    xpTotal: s.xpTotal,
    sessions: s.sessions,
    activeExam: s.activeExam,
    daily: s.daily,
    settings: s.settings,
    lastBackupAt: s.lastBackupAt,
    seenDataVersion: s.seenDataVersion,
    seenQuestionCount: s.seenQuestionCount,
  }
}

export const todayStat = (days: Record<string, DayStat>): DayStat =>
  days[dayKey()] ?? { answered: 0, correct: 0, xp: 0, goalBonus: false }

/** 범위 밖 문제 보이기 설정 */
export function useShowOut(): boolean {
  return useProgress((s) => s.settings.showOutOfScope)
}
