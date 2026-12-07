import { create } from 'zustand'
import { useProgress } from '../store/progress'
import { QuestionBankSchema, type Question, type QuestionBank } from './schema'

interface BankState {
  status: 'idle' | 'loading' | 'ready' | 'error'
  error?: string
  bank?: QuestionBank
  byId: Map<string, Question>
  /** 새 문제 묶음 알림 문구 */
  notice: string | null
  clearNotice: () => void
  load: () => Promise<void>
}

/** public/data/questions.json 을 불러온다 (서비스 워커가 캐시해서 오프라인에서도 열림) */
export const useBank = create<BankState>()((set, get) => ({
  status: 'idle',
  byId: new Map(),
  notice: null,
  clearNotice: () => set({ notice: null }),
  load: async () => {
    if (get().status === 'loading' || get().status === 'ready') return
    set({ status: 'loading' })
    try {
      const res = await fetch(`${import.meta.env.BASE_URL}data/questions.json`, { cache: 'no-cache' })
      if (!res.ok) throw new Error(`문제 파일을 못 불러왔어요 (${res.status})`)
      const bank = QuestionBankSchema.parse(await res.json())
      set({ status: 'ready', bank, byId: new Map(bank.questions.map((q) => [q.id, q])), notice: dataNotice(bank) })
    } catch (e) {
      set({ status: 'error', error: (e as Error).message })
    }
  },
}))

export function useQuestions(): Question[] {
  return useBank((s) => s.bank?.questions ?? EMPTY)
}
const EMPTY: Question[] = []

export function imgUrl(src: string): string {
  return `${import.meta.env.BASE_URL}${src}`
}

/** 마지막으로 본 데이터와 비교해 새 문제 알림을 만든다 (처음 열 때는 알림 없음) */
function dataNotice(bank: QuestionBank): string | null {
  const p = useProgress.getState()
  if (p.seenDataVersion === bank.version) return null
  const prevCount = p.seenQuestionCount
  p.markDataSeen(bank.version, bank.questions.length)
  if (!p.seenDataVersion) return null
  const added = bank.questions.length - (prevCount ?? bank.questions.length)
  return added > 0 ? `새 문제가 추가됐어요 (+${added}문제, 지금 ${bank.questions.length}문제)` : '문제 해설이 업데이트됐어요'
}
