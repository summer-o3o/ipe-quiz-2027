import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { useBank } from '../data/bank'
import { formatDuration, useWide } from '../lib/hooks'
import { grade, togglePick } from '../logic/grade'
import { gradeMock, gradePast } from '../logic/exam'
import { dueWarnings, paceStatus } from '../logic/pace'
import { AnimatePresence, motion } from 'motion/react'
import { useProgress, type ActiveSession, type SessionRecord } from '../store/progress'
import { ChoiceCard } from './ChoiceCard'
import { QuestionBody, StickyStem } from './QuizScreen'
import { BottomBar, Button, ChevronLeft, ChevronRight, FlagIcon, Modal, ProgressBar, XIcon } from './ui'
import { cx } from '../lib/cx'
import { sessionTitle } from '../logic/stats'

/** 문제 번호표: 푼 것·안 푼 것·깃발·현재 문제를 구분 (색 + 모양 + 글자) */
export function NumberGrid({ s, onJump }: { s: ActiveSession; onJump: (i: number) => void }) {
  const answered = s.qids.filter((id) => (s.answers[id]?.length ?? 0) > 0).length
  return (
    <div>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-2">
        <span className="inline-flex items-center gap-1">
          <span className="inline-block size-3 rounded bg-primary" /> 푼 문제 {answered}
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="inline-block size-3 rounded border-2 border-line" /> 안 푼 문제 {s.qids.length - answered}
        </span>
        <span className="inline-flex items-center gap-1 text-warn-ink">
          <FlagIcon className="size-3.5" filled /> 다시 보기 {s.flags.length}
        </span>
      </div>
      <ol className="mt-3 grid grid-cols-[repeat(auto-fill,minmax(2.75rem,1fr))] gap-1.5" aria-label="문제 번호표">
        {s.qids.map((id, i) => {
          const done = (s.answers[id]?.length ?? 0) > 0
          const flag = s.flags.includes(id)
          const cur = i === s.index
          return (
            <li key={id}>
              <button
                type="button"
                onClick={() => onJump(i)}
                aria-current={cur ? 'step' : undefined}
                aria-label={`${i + 1}번 ${done ? '푼 문제' : '안 푼 문제'}${flag ? ', 다시 보기' : ''}`}
                className={cx(
                  'relative grid h-11 w-full place-items-center rounded-xl text-sm font-bold',
                  done ? 'bg-primary text-on-primary' : 'border-2 border-line bg-bg text-ink-2',
                  cur && 'ring-[3px] ring-ink ring-offset-2 ring-offset-bg',
                )}
              >
                {i + 1}
                {flag && <FlagIcon className="absolute -top-1 -right-1 size-4 rounded-sm bg-bg text-warn" filled />}
              </button>
            </li>
          )
        })}
      </ol>
    </div>
  )
}

/**
 * 실전 모드(정답을 안 보여 줌, 타이머, 깃발, 번호표).
 * 재미 요소는 모두 끈다. 상태는 저장소에 바로 저장되어 새로 고침해도 이어진다.
 */
export function ExamScreen() {
  const nav = useNavigate()
  const byId = useBank((s) => s.byId)
  const session = useProgress((s) => s.activeExam)
  const patch = useProgress((s) => s.patchActiveExam)
  const setActive = useProgress((s) => s.setActiveExam)
  const answerFn = useProgress((s) => s.answer)
  const addSession = useProgress((s) => s.addSession)
  const wide = useWide()
  const [gridOpen, setGridOpen] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const [leave, setLeave] = useState(false)
  const [toast, setToast] = useState<string | null>(null)
  const submitted = useRef(false)
  const stemEl = useRef<HTMLParagraphElement>(null)

  const submit = useCallback(() => {
    const s = useProgress.getState().activeExam
    if (!s || submitted.current) return
    submitted.current = true
    let noteAdded = 0
    const qs = s.qids.map((id) => byId.get(id)).filter((q): q is NonNullable<typeof q> => !!q)
    for (const q of qs) {
      const picked = s.answers[q.id] ?? []
      const g = grade(q.answer, picked)
      const ev = answerFn(q.id, picked, g.correct, 'exam')
      if (ev.addedToNote) noteAdded += 1
    }
    const eg = s.kind === 'past' ? gradePast(qs, s.answers) : gradeMock(qs, s.answers)
    const now = new Date()
    const rec: SessionRecord = {
      id: `${s.kind}-${now.getTime()}`,
      kind: s.kind,
      ...(s.examId ? { examId: s.examId } : {}),
      startedAt: s.startedAt,
      finishedAt: now.toISOString(),
      durationMs: s.totalMs - s.remainingMs,
      qids: s.qids,
      answers: s.answers,
      correct: eg.correct,
      total: eg.total,
      score: eg.average,
      passed: eg.passed,
      noteAdded,
    }
    addSession(rec)
    setActive(undefined)
    nav(`/result/${rec.id}`, { replace: true })
  }, [byId, answerFn, addSession, setActive, nav])

  // 남은 시간 경고 토스트는 6초 뒤 조용히 사라진다 (소리 없음)
  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(null), 6000)
    return () => clearTimeout(t)
  }, [toast])

  // 타이머: 1초마다 남은 시간을 저장 (앱이 닫혀 있던 시간은 빼지 않음 = 이어 풀기)
  useEffect(() => {
    if (!session) return
    let last = Date.now()
    const t = setInterval(() => {
      const now = Date.now()
      const delta = Math.min(now - last, 5000)
      last = now
      if (document.visibilityState !== 'visible') return
      const cur = useProgress.getState().activeExam
      if (!cur) return
      const remainingMs = Math.max(0, cur.remainingMs - delta)
      const due = dueWarnings(remainingMs, cur.totalMs, cur.warned ?? [])
      patch({ remainingMs, elapsedMs: cur.elapsedMs + delta, ...(due.length ? { warned: [...(cur.warned ?? []), ...due] } : {}) })
      if (due.length) setToast(`남은 시간 ${Math.min(...due)}분이에요. ${Math.min(...due) === 10 ? '안 푼 문제부터 답을 채워 두세요.' : '깃발 표시한 문제를 다시 볼 시간이에요.'}`)
      if (remainingMs <= 0) submit()
    }, 1000)
    return () => clearInterval(t)
  }, [session?.startedAt, patch, submit]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!session) {
    return (
      <div className="grid min-h-dvh place-items-center p-gutter text-center">
        <div>
          <p className="text-lg font-bold">진행 중인 세트가 없어요</p>
          <Button className="mt-4" onClick={() => nav('/exam')}>
            돌아가기
          </Button>
        </div>
      </div>
    )
  }

  const q = byId.get(session.qids[session.index])
  const picked = q ? (session.answers[q.id] ?? []) : []
  const flagged = q ? session.flags.includes(q.id) : false
  const answered = session.qids.filter((id) => (session.answers[id]?.length ?? 0) > 0).length
  const unanswered = session.qids.length - answered
  const low = session.remainingMs < 10 * 60 * 1000
  const last = session.index === session.qids.length - 1
  const go = (i: number) => {
    patch({ index: Math.max(0, Math.min(session.qids.length - 1, i)) })
    setGridOpen(false)
    window.scrollTo({ top: 0 })
  }
  const pace = paceStatus(session.totalMs - session.remainingMs, answered, session.totalMs, session.qids.length)
  const title = sessionTitle(session)

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-20 bg-bg/95 backdrop-blur pt-safe">
        <div className="mx-auto flex w-full max-w-[min(100%,90rem)] items-center gap-3 px-gutter py-3">
          <button type="button" onClick={() => setLeave(true)} className="-ml-2 grid size-11 shrink-0 place-items-center rounded-full hover:bg-surface" aria-label="나가기">
            <XIcon className="size-6 text-muted" />
          </button>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-bold">{title}</p>
            <div className="mt-1">
              <ProgressBar value={answered} max={session.qids.length} />
            </div>
          </div>
          <span className="flex shrink-0 flex-col items-end">
              <span className={cx('rounded-xl px-3 py-1 font-mono text-lg font-bold tabular-nums', low ? 'bg-bad-soft text-bad-ink' : 'bg-surface text-ink')} role="timer" aria-label="남은 시간">
                {formatDuration(session.remainingMs)}
              </span>
              {pace && (
                <span className={cx('mt-0.5 text-xs font-semibold', pace.state === 'hurry' ? 'text-warn-ink' : 'text-muted')} aria-live="polite">
                  {pace.state === 'hurry' ? '⏱ ' : pace.state === 'good' ? '✓ ' : ''}
                  {pace.label}
                </span>
              )}
            </span>
          {!wide && (
            <button type="button" onClick={() => setGridOpen(true)} className="shrink-0 rounded-xl bg-surface px-3 py-2 text-sm font-semibold" aria-label="문제 번호표 열기">
              번호표
            </button>
          )}
        </div>
        {q && <StickyStem q={q} stemRef={stemEl} />}
      </header>

      <main className="mx-auto w-full max-w-[min(100%,90rem)] flex-1 px-gutter pb-40 pt-2">
        <div className="auto-cols">
          <div className="min-w-0">
            {q && (
              <>
                <QuestionBody q={q} index={session.index} total={session.qids.length} stemRef={stemEl} />
                <div className="prose-q mt-5 space-y-3" role="group" aria-label="보기">
                  {q.choices.map((c) => (
                    <ChoiceCard
                      key={c.label}
                      choice={c}
                      mark={picked.includes(c.label) ? 'selected' : 'none'}
                      onClick={() => patch({ answers: { ...session.answers, [q.id]: togglePick(picked, c.label, q.pick) } })}
                    />
                  ))}
                </div>
              </>
            )}
          </div>
          {wide && (
            <aside className="sticky top-24 rounded-card bg-surface p-card" aria-label="문제 번호표">
              <NumberGrid s={session} onJump={go} />
              <Button tone="soft" className="mt-4 w-full" onClick={() => setConfirm(true)}>
                제출하기
              </Button>
            </aside>
          )}
        </div>
      </main>

      <BottomBar>
        <Button tone="soft" big className="!w-auto shrink-0" onClick={() => go(session.index - 1)} disabled={session.index === 0} aria-label="이전 문제">
          <ChevronLeft className="size-6" />
        </Button>
        <Button
          tone="soft"
          big
          className={cx('!w-auto shrink-0', flagged && '!bg-warn-soft !text-warn-ink')}
          onClick={() => q && patch({ flags: flagged ? session.flags.filter((f) => f !== q.id) : [...session.flags, q.id] })}
          aria-pressed={flagged}
        >
          <FlagIcon className="size-5" filled={flagged} />
          <span className="hidden min-[26rem]:inline">{flagged ? '깃발 해제' : '나중에 다시 보기'}</span>
        </Button>
        {last ? (
          <Button big onClick={() => setConfirm(true)}>
            제출하기
          </Button>
        ) : (
          <Button big onClick={() => go(session.index + 1)}>
            다음 <ChevronRight className="size-5" />
          </Button>
        )}
      </BottomBar>

      {gridOpen && !wide && (
        <div className="fixed inset-0 z-40 bg-black/40" onClick={() => setGridOpen(false)} role="dialog" aria-modal="true" aria-label="문제 번호표">
          <div className="absolute inset-x-0 bottom-0 max-h-[80dvh] overflow-y-auto rounded-t-[1.75rem] bg-bg p-gutter pb-safe" onClick={(e) => e.stopPropagation()}>
            <div className="mb-3 flex items-center justify-between">
              <p className="text-lg font-bold">문제 번호표</p>
              <button type="button" className="grid size-11 place-items-center" onClick={() => setGridOpen(false)} aria-label="닫기">
                <XIcon className="size-5" />
              </button>
            </div>
            <NumberGrid s={session} onJump={go} />
            <Button tone="soft" big className="mt-4" onClick={() => setConfirm(true)}>
              제출하기
            </Button>
          </div>
        </div>
      )}

      <AnimatePresence>
        {toast && (
          <motion.div
            role="status"
            initial={{ opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
            className="fixed inset-x-0 top-[calc(env(safe-area-inset-top)+4.75rem)] z-[60] flex justify-center px-3"
          >
            <button type="button" onClick={() => setToast(null)} className="rounded-2xl bg-ink px-5 py-3 text-sm font-semibold text-bg shadow-xl">
              {toast}
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      <Modal
        open={confirm}
        onClose={() => setConfirm(false)}
        title="제출할까요?"
        actions={
          <>
            <Button tone="soft" className="flex-1" onClick={() => setConfirm(false)}>
              더 풀기
            </Button>
            <Button className="flex-1" onClick={submit}>
              제출
            </Button>
          </>
        }
      >
        {unanswered > 0 ? `안 푼 문제가 ${unanswered}개 있어요. ` : '모든 문제를 풀었어요. '}
        {session.flags.length > 0 ? `깃발 표시한 문제 ${session.flags.length}개.` : ''}
        {unanswered > 0 && ' 안 푼 문제는 틀린 것으로 채점돼요.'}
      </Modal>
      <Modal
        open={leave}
        onClose={() => setLeave(false)}
        title="잠시 나갈까요?"
        actions={
          <>
            <Button tone="soft" className="flex-1" onClick={() => nav('/')}>
              나가기 (이어 풀기)
            </Button>
            <Button className="flex-1" onClick={() => setLeave(false)}>
              계속 풀기
            </Button>
          </>
        }
      >
        답과 남은 시간은 저장돼요. 홈의 이어 풀기 카드에서 계속할 수 있어요.
      </Modal>
    </div>
  )
}

