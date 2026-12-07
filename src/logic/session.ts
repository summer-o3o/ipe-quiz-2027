import type { ActiveSession } from '../store/progress'

export function newSession(kind: ActiveSession['kind'], qids: string[], minutes: number, examId?: string): ActiveSession {
  const totalMs = minutes * 60 * 1000
  return {
    kind,
    ...(examId ? { examId } : {}),
    qids,
    answers: {},
    flags: [],
    index: 0,
    startedAt: new Date().toISOString(),
    remainingMs: totalMs,
    totalMs,
    elapsedMs: 0,
  }
}
