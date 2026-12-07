import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useBank } from '../data/bank'
import { ZoomImage } from './ZoomImage'
import type { Question } from '../data/schema'
import { feedback } from '../lib/feedback'
import { useWide } from '../lib/hooks'
import { grade, markFor, togglePick, type GradeResult } from '../logic/grade'
import { ENCOURAGE, GOAL_DONE, GRADUATE, nextPhrase, pickPhrase, PRAISE } from '../logic/phrases'
import { isComboMilestone, nextCombo, type Mode } from '../logic/progress'
import { todayStat, useProgress } from '../store/progress'
import { ChoiceCard, Marked } from './ChoiceCard'
import { findHighlights } from '../logic/keywords'
import { ExplanationView, QuestionTags } from './Explanation'
import { Celebration, ComboBadge, Confetti, XPFloat } from './Fun'
import { MemoField } from './MemoField'
import { ResultSheet } from './ResultSheet'
import { BottomBar, Button, OutBadge, ProgressBar, SeenBadge, XIcon } from './ui'
import { sourceLabel, topicByKey } from '../data/topics'
import { cx } from '../lib/cx'

export interface QuizSummary {
  answered: number
  correct: number
  bestCombo: number
  xp: number
  noteAdded: number
  graduated: number
  durationMs: number
  results: boolean[]
  answers: Record<string, string[]>
}

/** 문제 위 한 줄: 출처 · 원래 과목 · 새 과목·유형 · N회 출제 · 범위 밖 */
export function QuestionMeta({ q, index, total }: { q: Question; index?: number; total?: number }) {
  return (
    <p className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-sm font-semibold text-muted">
      {index !== undefined && total !== undefined && <span>{index + 1} / {total} ·</span>}
      <span>{sourceLabel(q)}</span>
      {q.oldSubject && q.oldSubjectNo !== q.subject && <span className="font-normal">· 원래 {q.oldSubjectNo}과목 {q.oldSubject}</span>}
      <span className="text-primary">· {q.outOfScope ? '2027 범위 밖' : `${q.subject}과목 ${topicByKey(q.topic)?.name ?? ''}`}</span>
      <SeenBadge n={q.seenIn.length} />
      {q.outOfScope && <OutBadge reason={q.outReason ?? topicByKey(q.topic)?.name} />}
    </p>
  )
}

/** 박스 글·코드 (줄바꿈 그대로, 코드는 고정폭) */
export function QuestionBox({ q, marks }: { q: Question; marks?: readonly string[] }) {
  if (!q.body) return null
  return q.bodyKind === 'code' ? (
    <pre className="mt-3 overflow-x-auto rounded-xl bg-surface-2 p-3.5 font-mono text-[0.85rem] leading-relaxed text-ink" data-code>
      <code>
        <Marked text={q.body} marks={marks} />
      </code>
    </pre>
  ) : (
    <div className="mt-3 whitespace-pre-line rounded-xl border-2 border-line px-4 py-3 leading-relaxed text-ink">
      <Marked text={q.body} marks={marks} />
    </div>
  )
}

export function QuestionBody({ q, index, total, marks, stemRef }: { q: Question; index?: number; total?: number; marks?: readonly string[]; stemRef?: React.Ref<HTMLParagraphElement> }) {
  return (
    <div className="prose-q">
      <QuestionMeta q={q} index={index} total={total} />
      <p ref={stemRef} className="mt-2 whitespace-pre-line text-lg leading-relaxed font-medium">
        <Marked text={q.stem} marks={marks} />
      </p>
      {q.images.map((img) => (
        <ZoomImage key={img.src} src={img.src} w={img.w} h={img.h} alt="문제 그림" className="mt-3" />
      ))}
      <QuestionBox q={q} marks={marks} />
    </div>
  )
}

/**
 * 문제 글이 머리 뒤로 사라지면 머리 아래에 한 줄로 따라오는 문제 글 (누르면 펼침·접기).
 * 머리(sticky header) 안에 넣는다. 머리 아래에 겹쳐 띄우므로(absolute) 나타나도 머리 높이가 그대로라
 * 본문이 밀리지 않는다 → 경계에서 보였다 숨었다를 반복하며 깜빡이지 않는다.
 */
export function StickyStem({ q, stemRef, marks }: { q: Question; stemRef: React.RefObject<HTMLParagraphElement | null>; marks?: readonly string[] }) {
  const [gone, setGone] = useState(false)
  const [open, setOpen] = useState(false)
  useEffect(() => {
    const el = stemRef.current
    if (!el) return
    // 머리 높이만큼 위를 잘라 본다 (실전 모드 머리는 더 높다)
    const head = document.querySelector('header')?.getBoundingClientRect().height ?? 64
    const io = new IntersectionObserver(([e]) => setGone(!e.isIntersecting && e.boundingClientRect.top < 0), { rootMargin: `-${Math.round(head)}px 0px 0px 0px` })
    io.observe(el)
    return () => {
      io.disconnect()
      setGone(false)
      setOpen(false)
    }
  }, [q, stemRef])
  if (!gone) return null
  return (
    <div className="absolute inset-x-0 top-full mx-auto w-full max-w-[min(100%,90rem)] px-gutter pb-2" data-sticky-stem>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label={open ? '문제 글 접기' : '문제 글 전체 보기'}
        className="prose-q flex w-full items-start gap-2 rounded-2xl bg-surface px-3.5 py-2.5 text-left shadow-md ring-1 ring-line/60"
      >
        <span className="shrink-0 text-xs font-bold text-muted leading-6">문제</span>
        <span className={cx('min-w-0 flex-1 text-[0.95rem] leading-6', open ? 'max-h-[45dvh] overflow-y-auto whitespace-pre-line' : 'line-clamp-1')}>
          <Marked text={q.stem} marks={marks} />
        </span>
        <span className="shrink-0 text-xs font-bold leading-6 text-primary">{open ? '접기' : '펼치기'}</span>
      </button>
    </div>
  )
}

/**
 * 한 문제씩 풀기 화면 (한 문제씩·유형별 풀기·오답노트 다시 풀기).
 * 고르기 → 확인 → 결과 시트(정답·해설·오답 이유) → 계속.
 */
export function QuizScreen({
  mode,
  ids,
  initialIndex = 0,
  title,
  onExit,
  onFinish,
  onStep,
  endless,
  top,
}: {
  mode: Exclude<Mode, 'exam'>
  ids: string[]
  initialIndex?: number
  title: string
  onExit: (s: QuizSummary) => void
  onFinish: (s: QuizSummary) => void
  /** 문제 하나를 확인하고 "계속"을 눌렀을 때 (이어 풀기 저장용) */
  onStep?: (info: { index: number; qid: string; picked: string[]; correct: boolean; xp: number; addedToNote: boolean }) => void
  /** 한 문제씩 모드: 끝까지 가면 처음부터 다시 */
  endless?: boolean
  /** 문제 위에 놓을 것 (한 문제씩의 범위 고르기) */
  top?: React.ReactNode
}) {
  const byId = useBank((s) => s.byId)
  const settings = useProgress((s) => s.settings)
  const note = useProgress((s) => s.note)
  const days = useProgress((s) => s.days)
  const answer = useProgress((s) => s.answer)
  const addNote = useProgress((s) => s.addNote)
  const wide = useWide()

  const [index, setIndex] = useState(initialIndex)
  const [picked, setPicked] = useState<string[]>([])
  const [checked, setChecked] = useState<GradeResult | null>(null)
  const [combo, setCombo] = useState(0)
  const [burst, setBurst] = useState(false)
  const [confetti, setConfetti] = useState(0)
  const [xpFloat, setXpFloat] = useState({ amount: 0, k: 0 })
  const [phrase, setPhrase] = useState('')
  const [answeredCount, setAnsweredCount] = useState(0)
  const [noteMsg, setNoteMsg] = useState<string | undefined>()
  // 문제 글이 화면 위로 사라지면, 머리 아래에 한 줄로 따라오게 한다 (누르면 전체 펼침)
  const stemEl = useRef<HTMLParagraphElement>(null)
  const [celebrate, setCelebrate] = useState<null | { kind: 'goal' | 'graduate'; title: string; sub?: string }>(null)
  const summary = useRef<QuizSummary>({ answered: 0, correct: 0, bestCombo: 0, xp: 0, noteAdded: 0, graduated: 0, durationMs: 0, results: [], answers: {} })
  const startedAt = useRef(0)
  const lastStep = useRef<{ picked: string[]; correct: boolean; xp: number; addedToNote: boolean } | null>(null)

  useEffect(() => {
    startedAt.current = Date.now()
  }, [])

  const q = byId.get(ids[index])
  const fx = useMemo(() => ({ sound: settings.sound, vibration: settings.vibration }), [settings.sound, settings.vibration])
  const today = todayStat(days)

  const finishSummary = useCallback((): QuizSummary => ({ ...summary.current, durationMs: Date.now() - startedAt.current }), [])

  const onCheck = useCallback(() => {
    if (!q || picked.length !== q.pick) return
    const g = grade(q.answer, picked)
    const events = answer(q.id, picked, g.correct, mode)
    const s = summary.current
    s.answered += 1
    setAnsweredCount(s.answered)
    s.correct += g.correct ? 1 : 0
    s.results.push(g.correct)
    s.answers[q.id] = picked
    s.xp += events.xp
    if (events.addedToNote) s.noteAdded += 1
    if (events.graduated) s.graduated += 1

    const c = nextCombo(combo, g.correct)
    s.bestCombo = Math.max(s.bestCombo, c)
    setCombo(c)
    const milestone = g.correct && isComboMilestone(c)
    setBurst(milestone)

    setPhrase(g.correct ? nextPhrase(PRAISE, 'praise') : nextPhrase(ENCOURAGE, 'encourage'))
    setNoteMsg(!g.correct ? '오답노트에 넣었어요' : events.graduated ? '오답노트에서 졸업했어요!' : undefined)
    setChecked(g)
    if (events.xp > 0) setXpFloat({ amount: events.xp, k: Date.now() })
    feedback(g.correct ? (milestone ? 'combo' : 'correct') : 'wrong', fx)
    if (milestone) setConfetti(Date.now())
    if (events.graduated) {
      setConfetti(Date.now())
      feedback('graduate', fx)
      setCelebrate({ kind: 'graduate', title: pickPhrase(GRADUATE), sub: `${sourceLabel(q)} · 2번 연속 정답 · +20 XP` })
    } else if (events.goalReached) {
      setConfetti(Date.now())
      feedback('goal', fx)
      setCelebrate({ kind: 'goal', title: pickPhrase(GOAL_DONE), sub: `오늘 ${settings.dailyGoal}문제 달성 · +50 XP` })
    }
    lastStep.current = { picked, correct: g.correct, xp: events.xp, addedToNote: events.addedToNote }
    // 좁은 화면: 결과 시트 위로 내가 고른 보기와 정답 보기가 보이게 스크롤
    requestAnimationFrame(() => {
      const el = document.querySelector('[data-mark="wrong"], [data-mark="correct"]')
      el?.scrollIntoView({ block: 'center', behavior: 'smooth' })
    })
  }, [q, picked, answer, mode, combo, fx, settings.dailyGoal])

  const onContinue = useCallback(() => {
    if (!q) return
    if (lastStep.current) onStep?.({ index, qid: q.id, ...lastStep.current })
    lastStep.current = null
    setPicked([])
    setChecked(null)
    setBurst(false)
    setNoteMsg(undefined)
    window.scrollTo({ top: 0 })
    if (index + 1 >= ids.length) {
      if (endless) setIndex(0)
      else onFinish(finishSummary())
      return
    }
    setIndex(index + 1)
  }, [q, index, ids.length, endless, onFinish, onStep, finishSummary])

  // 키보드: 1~4 고르기, Enter 확인·계속
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!q || celebrate) return
      const t = e.target as HTMLElement
      if (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA') return
      if (e.key === 'Enter') {
        e.preventDefault()
        if (checked) onContinue()
        else onCheck()
        return
      }
      if (checked) return
      const k = e.key.toUpperCase()
      const i = /^[1-4]$/.test(k) ? Number(k) - 1 : -1
      if (i >= 0 && i < q.choices.length) setPicked((p) => togglePick(p, q.choices[i].label, q.pick))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [q, checked, onCheck, onContinue, celebrate])

  if (!q) {
    return <p className="p-gutter text-muted">문제를 불러오는 중…</p>
  }

  const inNote = !!note[q.id] && !note[q.id].graduatedAt
  const multi = q.pick > 1
  // 확인한 뒤에만: 문제 글·정답 보기 키워드는 노란 형광펜, 오답 보기 키워드는 빨간 형광펜
  const hl = checked ? findHighlights(q) : null

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-20 bg-bg/95 backdrop-blur pt-safe">
        <div className="mx-auto flex w-full max-w-[min(100%,90rem)] items-center gap-3 px-gutter py-3">
          <button type="button" onClick={() => onExit(finishSummary())} className="-ml-2 grid size-11 shrink-0 place-items-center rounded-full hover:bg-surface" aria-label="그만 풀기">
            <XIcon className="size-6 text-muted" />
          </button>
          <div className="min-w-0 flex-1">
            <ProgressBar value={endless ? answeredCount % 10 || (answeredCount > 0 ? 10 : 0) : index + (checked ? 1 : 0)} max={endless ? 10 : ids.length} tone={checked?.correct ? 'ok' : 'primary'} />
          </div>
          {!endless && (
            <span className="shrink-0 text-sm font-bold tabular-nums text-ink-2" aria-label={`${ids.length}문제 중 ${index + (checked ? 1 : 0)}문제 풂`}>
              {index + (checked ? 1 : 0)}/{ids.length}
            </span>
          )}
          <ComboBadge combo={combo} burst={burst} />
          <span className="hidden shrink-0 text-sm font-semibold text-muted min-[24rem]:inline" title="오늘 푼 문제">
            오늘 {today.answered}
          </span>
        </div>
        <p className="sr-only">{title}</p>
        <StickyStem q={q} stemRef={stemEl} marks={hl?.stem} />
      </header>

      <main className="mx-auto w-full max-w-[min(100%,90rem)] flex-1 px-gutter pb-48 pt-2">
        <div className="auto-cols">
          <div className="min-w-0">
            {top}
            <QuestionBody q={q} index={endless ? undefined : index} total={endless ? undefined : ids.length} marks={hl?.stem} stemRef={stemEl} />
            <div className="prose-q mt-5 space-y-3" role="group" aria-label="보기">
              {q.choices.map((c) => (
                <ChoiceCard
                  key={c.label}
                  choice={c}
                  multi={multi}
                  fun
                  mark={markFor(c.label, q.answer, picked, !!checked)}
                  marks={hl?.choices[c.label]?.keys}
                  tone={hl?.choices[c.label]?.tone}
                  stemKeys={hl?.stem}
                  disabled={!!checked}
                  reason={
                    !checked
                      ? undefined
                      : !q.answer.includes(c.label)
                        ? q.explanation.wrong[c.label]
                        : c.label === q.answer[0]
                          ? { title: '정답 이유', lines: q.explanation.correct, key: hl?.line ? { line: hl.line, marks: [...hl.stem, ...hl.answerKeys] } : undefined, answers: q.answer.map((l) => ({ label: l, keys: hl?.choices[l]?.keys ?? [] })) }
                          : undefined
                  }
                  onClick={() => {
                    setPicked((p) => togglePick(p, c.label, q.pick))
                    feedback('tap', { sound: false, vibration: settings.vibration })
                  }}
                />
              ))}
            </div>
          </div>
          {wide && (
            <aside className="sticky top-20 min-w-0 space-y-4" aria-label="해설과 정보">
              {checked ? (
                <div className="rounded-card bg-surface p-card">
                  <ExplanationView q={q} picked={picked} reasonsInline />
                </div>
              ) : (
                <div className="space-y-4 rounded-card bg-surface p-card text-sm text-ink-2">
                  <p className="font-bold text-ink">{title}</p>
                  <QuestionTags q={q} />
                  <p>보기를 고르고 확인을 누르면 여기에 정답과 해설이 나와요. 키보드: 1~{q.choices.length} 고르기, Enter 확인</p>
                </div>
              )}
              <MemoField qid={q.id} />
            </aside>
          )}
        </div>
        {!wide && checked && (
          <div className="prose-q mt-6 space-y-4">
            <section className="rounded-card bg-surface p-card" aria-label="해설">
              <ExplanationView q={q} picked={picked} reasonsInline />
            </section>
            <MemoField qid={q.id} />
          </div>
        )}
      </main>

      {!checked && (
        <BottomBar>
          <Button big disabled={picked.length !== q.pick} onClick={onCheck} className={cx(picked.length === q.pick && 'shadow-lg shadow-primary/25')}>
            확인
          </Button>
        </BottomBar>
      )}
      {checked && (
        <ResultSheet
          q={q}
          correct={checked.correct}
          phrase={phrase}
          noteMsg={noteMsg}
          inNote={inNote}
          onAddNote={() => {
            addNote(q.id)
            setNoteMsg('오답노트에 넣었어요')
          }}
          onContinue={onContinue}
          continueLabel={!endless && index + 1 >= ids.length ? '결과 보기' : '계속'}
        />
      )}
      <XPFloat amount={xpFloat.amount} k={xpFloat.k} />
      <Confetti fire={confetti} />
      <Celebration
        open={!!celebrate}
        kind={celebrate?.kind ?? 'goal'}
        title={celebrate?.title ?? ''}
        sub={celebrate?.sub}
        goal={{ value: today.answered, goal: settings.dailyGoal }}
        onClose={() => setCelebrate(null)}
      />
    </div>
  )
}
