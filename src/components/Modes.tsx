import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { useBank } from '../data/bank'
import { THEMES, type Theme } from '../data/schema'
import { SUBJECTS, THEME_INFO, topicByKey, topicsOfSubject } from '../data/topics'
import { formatDate } from '../lib/hooks'
import { cx } from '../lib/cx'
import { pacePlan } from '../logic/pace'
import { pastIds, pastMinutes, pickMock, PER_SUBJECT } from '../logic/exam'
import { dayKey } from '../logic/progress'
import { shuffle } from '../logic/select'
import { newSession } from '../logic/session'
import { examTitle, sessionTitle } from '../logic/stats'
import { useProgress, useShowOut } from '../store/progress'
import { accuracyOf, frequentList, makeDaily, usePool } from '../logic/pools'
import { SessionCard } from './ExamResult'
import { ExamScreen } from './ExamScreen'
import { QuizScreen, type QuizSummary } from './QuizScreen'
import { SwipeResume } from './SwipeResume'
import { Badge, Button, Card, ChevronRight, Empty, Modal, Page, PageHeader, SeenBadge } from './ui'

function AccBadge({ acc }: { acc: number | null }) {
  if (acc === null) return null
  return <Badge tone={acc >= 60 ? 'ok' : acc >= 40 ? 'warn' : 'bad'}>정답률 {acc}%</Badge>
}

/** 목록 한 줄 (누르면 이동) */
function RowLink({ to, title, sub, children, disabled }: { to: string; title: React.ReactNode; sub?: React.ReactNode; children?: React.ReactNode; disabled?: boolean }) {
  return (
    <Link
      to={disabled ? '#' : to}
      aria-disabled={disabled}
      onClick={(e) => disabled && e.preventDefault()}
      className={cx('flex min-h-tap items-center gap-3 rounded-card bg-surface p-card transition active:scale-[0.99]', disabled ? 'opacity-55' : 'hover:bg-surface-2')}
    >
      <span className="min-w-0 flex-1">
        <span className="block text-lg font-bold">{title}</span>
        {sub && <span className="block text-sm text-muted">{sub}</span>}
        {children && <span className="mt-1.5 flex flex-wrap gap-1.5 text-xs">{children}</span>}
      </span>
      <ChevronRight className="size-5 shrink-0 text-muted" />
    </Link>
  )
}

/** 세션이 끝난 뒤 결과 카드 */
function SummaryScreen({ title, s, onAgain, again }: { title: string; s: QuizSummary; onAgain?: () => void; again?: string }) {
  const nav = useNavigate()
  return (
    <>
      <PageHeader title={title} />
      <Page>
        <div className="prose-q space-y-4">
          <SessionCard correct={s.correct} total={s.answered} bestCombo={s.bestCombo} xp={s.xp} durationMs={s.durationMs} noteAdded={s.noteAdded} graduated={s.graduated} />
          <div className="flex gap-2">
            <Button tone="soft" className="flex-1" onClick={() => nav('/')}>
              홈으로
            </Button>
            {onAgain && (
              <Button className="flex-1" onClick={onAgain}>
                {again}
              </Button>
            )}
          </div>
        </div>
      </Page>
    </>
  )
}

/** 문제 묶음 하나를 한 문제씩 푸는 공통 화면 (끝나면 결과 카드, 다시 섞어서 풀기) */
function RunList({ mode, ids, title, top, back, keepOrder }: { mode: 'topic' | 'theme' | 'year' | 'frequent' | 'daily' | 'single'; ids: string[]; title: string; top?: React.ReactNode; back: string; keepOrder?: boolean }) {
  const nav = useNavigate()
  const [round, setRound] = useState(0)
  const [summary, setSummary] = useState<QuizSummary | null>(null)
  const key = ids.join(',')
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const order = useMemo(() => (keepOrder ? ids : shuffle(ids)), [key, round, keepOrder])
  if (!order.length) return <Empty title="풀 문제가 없어요" to={back} cta="돌아가기" />
  if (summary)
    return (
      <SummaryScreen
        title={`${title} 결과`}
        s={summary}
        again={keepOrder ? '처음부터 다시 풀기' : '다시 섞어서 풀기'}
        onAgain={() => {
          setSummary(null)
          setRound((r) => r + 1)
        }}
      />
    )
  return <QuizScreen key={`${key}-${round}`} mode={mode} ids={order} title={title} top={top} onExit={(s) => (s.answered ? setSummary(s) : nav(back))} onFinish={setSummary} />
}

function Chip({ children }: { children: React.ReactNode }) {
  return <p className="prose-q mb-3 flex flex-wrap items-center gap-1.5 text-sm font-bold text-primary">{children}</p>
}

function useStartGuard() {
  const active = useProgress((s) => s.activeExam)
  const [pending, setPending] = useState<null | (() => void)>(null)
  const start = (fn: () => void) => (active ? setPending(() => fn) : fn())
  const modal = (
    <Modal
      open={!!pending}
      onClose={() => setPending(null)}
      title="진행 중인 시험이 있어요"
      actions={
        <>
          <Button tone="soft" className="flex-1" onClick={() => setPending(null)}>
            취소
          </Button>
          <Button
            tone="bad"
            className="flex-1"
            onClick={() => {
              const fn = pending
              setPending(null)
              fn?.()
            }}
          >
            버리고 새로 시작
          </Button>
        </>
      }
    >
      새로 시작하면 진행 중인 시험의 답이 사라져요.
    </Modal>
  )
  return { start, modal }
}

function ResumeCard() {
  const active = useProgress((s) => s.activeExam)
  const setActive = useProgress((s) => s.setActiveExam)
  if (!active) return null
  return (
    <div className="mt-4">
      <SwipeResume to="/exam/run" name={sessionTitle(active)} onDelete={() => setActive(undefined)} className="bg-primary text-on-primary">
        <span className="flex-1 font-bold">{sessionTitle(active)} 이어 풀기</span>
        <ChevronRight className="size-6" />
      </SwipeResume>
    </div>
  )
}

/* ───────── 실전 모의고사 ───────── */

export function ExamHome() {
  const nav = useNavigate()
  const questions = useBank((s) => s.bank?.questions ?? [])
  const stats = useProgress((s) => s.stats)
  const sessions = useProgress((s) => s.sessions)
  const settings = useProgress((s) => s.settings)
  const setActive = useProgress((s) => s.setActiveExam)
  const { start, modal } = useStartGuard()
  const pool = questions.filter((q) => !q.outOfScope && (!settings.mockRecentOnly || (q.exam?.year ?? 0) >= 2020 || !q.exam))
  const counts = SUBJECTS.map((s) => pool.filter((q) => q.subject === s.no).length)
  const total = counts.reduce((a, n) => a + Math.min(n, PER_SUBJECT), 0)
  const p = pacePlan(settings.examMinutes, 80)
  const recs = sessions.filter((r) => r.kind === 'mock')
  const go = () =>
    start(() => {
      setActive(newSession('mock', pickMock(pool, (id) => !!stats[id]), settings.examMinutes))
      nav('/exam/run')
    })
  return (
    <>
      <PageHeader title="실전 모의고사" />
      <Page>
        <p className="prose-q text-ink-2">4과목 × 20문항 = 80문항 · {settings.examMinutes}분 · 푸는 동안에는 정답을 보여 주지 않아요. 중간에 닫아도 답과 남은 시간이 저장돼요.</p>
        <Card className="prose-q mt-4">
          <p className="font-bold">합격 기준</p>
          <ul className="mt-1.5 space-y-1 text-ink-2">
            <li>과목마다 40점 이상 (20문항 중 8개 이상) — 한 과목이라도 7개 이하면 과락</li>
            <li>평균 60점 이상 (80문항 중 48개 이상)</li>
            <li>시간 배분: 문제당 약 {p.perQuestionMin}분 · {p.firstPassMin}분 안에 1회독 · 남은 {p.reviewMin}분은 깃발 문제 다시 보기</li>
          </ul>
        </Card>
        <Card className="prose-q mt-4">
          <p className="font-bold">출제 범위</p>
          <ul className="mt-3 grid grid-cols-2 gap-2 text-sm">
            {SUBJECTS.map((s, i) => (
              <li key={s.no} className="rounded-xl bg-bg px-3 py-2">
                <span className="font-semibold">{s.short}</span> <span className="text-muted">{s.name}</span>
                <span className={cx('block tabular-nums', counts[i] < PER_SUBJECT ? 'text-warn-ink' : 'text-ink-2')}>
                  {counts[i]}문제{counts[i] < PER_SUBJECT ? ` (20개가 안 돼서 ${counts[i]}개만)` : ''}
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-muted">과목마다 20문항을 골라요. 안 푼 문제를 먼저 골라요.</p>
        </Card>
        <ResumeCard />
        <Button big className="mt-4" disabled={total === 0} onClick={go}>
          모의고사 시작 ({total}문항)
        </Button>
        {recs.length > 0 && (
          <Card className="mt-4">
            <p className="font-bold">지난 모의고사</p>
            <ul className="mt-2 space-y-1.5 text-sm">
              {[...recs].reverse().slice(0, 10).map((r) => (
                <li key={r.id}>
                  <Link to={`/result/${r.id}`} className="flex justify-between gap-2 border-t border-line pt-1.5">
                    <span>{formatDate(r.finishedAt)}</span>
                    <span className="tabular-nums">
                      <b className={r.passed ? 'text-ok-ink' : 'text-bad-ink'}>{r.score}점 {r.passed ? '합격' : '불합격'}</b>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </Card>
        )}
      </Page>
      {modal}
    </>
  )
}

export function ExamRun() {
  return <ExamScreen />
}

/* ───────── 연도별 풀기 ───────── */

export function YearHome() {
  const bank = useBank((s) => s.bank)
  const stats = useProgress((s) => s.stats)
  const years = [...new Set((bank?.exams ?? []).map((e) => e.year))].sort((a, b) => b - a)
  return (
    <>
      <PageHeader title="회차별 풀기" />
      <Page>
        <p className="prose-q text-ink-2">모의고사 세트를 골라 처음부터 순서대로 풀어요. 4과목 80문항이에요.</p>
        <ul className="auto-cards mt-4">
          {years.map((y) => {
            const qs = (bank?.questions ?? []).filter((q) => q.exam?.year === y)
            const exams = (bank?.exams ?? []).filter((e) => e.year === y)
            const inScope = qs.filter((q) => !q.outOfScope).length
            const { acc } = accuracyOf(qs, stats)
            return (
              <li key={y}>
                <RowLink to={`/year/${y}`} title={`${y} 출제기준`} sub={`모의고사 ${exams.length}회 · ${qs.length}문제`}>
                  <Badge tone="primary">2027 범위 안 {inScope}문항</Badge>
                  <AccBadge acc={acc} />
                </RowLink>
              </li>
            )
          })}
        </ul>
        {years.length === 0 && <p className="mt-6 text-center text-muted">아직 모의고사가 없어요.</p>}
      </Page>
    </>
  )
}

export function YearDetail() {
  const { year } = useParams()
  const nav = useNavigate()
  const bank = useBank((s) => s.bank)
  const stats = useProgress((s) => s.stats)
  const sessions = useProgress((s) => s.sessions)
  const setActive = useProgress((s) => s.setActiveExam)
  const { start, modal } = useStartGuard()
  const exams = (bank?.exams ?? []).filter((e) => String(e.year) === year)
  if (!exams.length) return <Empty title="이 연도 문제가 없어요" to="/year" cta="모의고사 고르기" />
  return (
    <>
      <PageHeader title={`${year}년 기준 모의고사`} back="/year" />
      <Page>
        <ul className="auto-cards">
          {exams.map((e) => {
            const qs = (bank?.questions ?? []).filter((q) => q.exam?.id === e.id)
            const inScope = qs.filter((q) => !q.outOfScope).length
            const { acc, unseen } = accuracyOf(qs, stats)
            const recs = sessions.filter((r) => r.kind === 'past' && r.examId === e.id)
            const last = recs[recs.length - 1]
            const minutes = pastMinutes(e.total)
            return (
              <li key={e.id}>
                <Card className="h-full">
                  <p className="text-lg font-bold">{e.round}회</p>
                  <p className="text-sm text-muted">
                    {e.ready}/{e.total}문제 · {e.subjects.map((s) => s.name).join(' · ')}
                  </p>
                  <p className="mt-1.5 flex flex-wrap gap-1.5 text-xs">
                    <Badge tone="primary">2027 범위 안 {inScope}문항</Badge>
                    {qs.length - inScope > 0 && <Badge tone="warn">범위 밖 {qs.length - inScope}</Badge>}
                    <Badge>안 푼 문제 {unseen}</Badge>
                    <AccBadge acc={acc} />
                    {last && <Badge tone={last.passed ? 'ok' : 'bad'}>시험 {last.score}점</Badge>}
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button
                      className="flex-1"
                      onClick={() =>
                        start(() => {
                          setActive(newSession('past', pastIds(e, bank?.questions ?? []), minutes, e.id))
                          nav('/exam/run')
                        })
                      }
                    >
                      시험처럼 ({minutes}분)
                    </Button>
                    <Button tone="soft" className="flex-1" onClick={() => nav(`/year/run?e=${e.id}`)}>
                      한 문제씩 (바로 해설)
                    </Button>
                  </div>
                </Card>
              </li>
            )
          })}
        </ul>
        <p className="prose-q mt-4 text-sm text-muted">시험처럼 풀면 과목별로 채점하고 과락·합격을 알려 줘요.</p>
      </Page>
      {modal}
    </>
  )
}

export function YearRun() {
  const [params] = useSearchParams()
  const bank = useBank((s) => s.bank)
  const e = bank?.exams.find((x) => x.id === params.get('e'))
  const ids = e ? pastIds(e, bank?.questions ?? []) : []
  if (!e) return <Empty title="회차를 찾을 수 없어요" to="/year" cta="모의고사 고르기" />
  return <RunList mode="year" ids={ids} keepOrder title={examTitle(e.id, e.round)} back={`/year/${e.year}`} top={<Chip><span className="rounded-full bg-primary-soft px-3 py-1">{examTitle(e.id, e.round)} · 세트 순서</span></Chip>} />
}

/* ───────── 유형별 풀기 ───────── */

export function TopicHome() {
  const pool = usePool()
  const stats = useProgress((s) => s.stats)
  const showOut = useShowOut()
  const subjects = [...SUBJECTS.map((s) => ({ no: s.no as number, title: `${s.short} ${s.name}` })), ...(showOut ? [{ no: 0, title: '2027 범위 밖' }] : [])]
  return (
    <>
      <PageHeader title="유형별 풀기" />
      <Page>
        <p className="prose-q text-ink-2">2027 출제기준 과목 → 주요항목을 골라 무작위 순서로 풀어요. 고르면 바로 정답과 해설이 나와요.</p>
        <div className="mt-4 space-y-6">
          {subjects.map((s) => {
            const sq = pool.filter((q) => (s.no === 0 ? q.outOfScope : q.subject === s.no && !q.outOfScope))
            const sAcc = accuracyOf(sq, stats).acc
            const topics = s.no === 0 ? [...new Set(sq.map((q) => q.topic))].map((k) => topicByKey(k)!).filter(Boolean) : topicsOfSubject(s.no)
            return (
              <section key={s.no}>
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-lg font-extrabold">
                    {s.title} <span className="text-sm font-semibold text-muted">{sq.length}문제</span> <AccBadge acc={sAcc} />
                  </h2>
                  {sq.length > 0 && s.no > 0 && (
                    <Link to={`/topic/run?s=${s.no}`} className="min-h-10 content-center text-sm font-semibold text-primary">
                      과목 전체 풀기
                    </Link>
                  )}
                </div>
                <ul className="auto-cards">
                  {topics.map((t) => {
                    const qs = sq.filter((q) => q.topic === t.key)
                    const { acc, unseen } = accuracyOf(qs, stats)
                    return (
                      <li key={t.key}>
                        <RowLink to={`/topic/run?t=${t.key}`} disabled={!qs.length} title={<>{t.name} <span className="text-sm font-semibold text-muted">{qs.length}문제</span></>} sub={t.desc}>
                          {qs.length > 0 && <Badge>안 푼 문제 {unseen}</Badge>}
                          <AccBadge acc={acc} />
                        </RowLink>
                      </li>
                    )
                  })}
                </ul>
              </section>
            )
          })}
        </div>
      </Page>
    </>
  )
}

export function TopicRun() {
  const pool = usePool()
  const [params] = useSearchParams()
  const topic = topicByKey(params.get('t'))
  const sNo = Number(params.get('s'))
  const subj = SUBJECTS.find((s) => s.no === sNo)
  const ids = pool.filter((q) => (topic ? q.topic === topic.key : subj ? q.subject === subj.no && !q.outOfScope : false)).map((q) => q.id)
  const name = topic ? topic.name : subj ? `${subj.short} ${subj.name}` : ''
  return <RunList mode="topic" ids={ids} title={`유형별 풀기 · ${name}`} back="/topic" top={<Chip><span className="rounded-full bg-primary-soft px-3 py-1">{name}</span></Chip>} />
}

/* ───────── 주제별 풀기 ───────── */

export function ThemeHome() {
  const pool = usePool()
  const stats = useProgress((s) => s.stats)
  return (
    <>
      <PageHeader title="주제별 풀기" />
      <Page>
        <p className="prose-q text-ink-2">문제 모양으로 묶었어요. 계산·코드는 단계별 풀이와 변수표가 함께 나와요.</p>
        <ul className="auto-cards mt-4">
          {THEMES.map((t) => {
            const qs = pool.filter((q) => q.themes.includes(t))
            const { acc, unseen } = accuracyOf(qs, stats)
            return (
              <li key={t}>
                <RowLink to={`/theme/run?t=${t}`} disabled={!qs.length} title={<>{THEME_INFO[t].name} <span className="text-sm font-semibold text-muted">{qs.length}문제</span></>} sub={THEME_INFO[t].desc}>
                  {qs.length > 0 && <Badge>안 푼 문제 {unseen}</Badge>}
                  <AccBadge acc={acc} />
                </RowLink>
              </li>
            )
          })}
        </ul>
      </Page>
    </>
  )
}

export function ThemeRun() {
  const pool = usePool()
  const [params] = useSearchParams()
  const t = params.get('t') as Theme | null
  const info = t && THEME_INFO[t]
  const ids = info ? pool.filter((q) => q.themes.includes(t!)).map((q) => q.id) : []
  if (!info) return <Empty title="주제를 찾을 수 없어요" to="/theme" cta="주제 고르기" />
  return <RunList mode="theme" ids={ids} title={`주제별 풀기 · ${info.name}`} back="/theme" top={<Chip><span className="rounded-full bg-primary-soft px-3 py-1">{info.name}</span></Chip>} />
}

/* ───────── 자주 나온 문제 ───────── */

export function FrequentHome() {
  const pool = usePool()
  const stats = useProgress((s) => s.stats)
  const [min, setMin] = useState(2)
  const list = frequentList(pool, min)
  const maxSeen = Math.max(2, ...pool.map((q) => q.seenIn.length))
  return (
    <>
      <PageHeader title="자주 나온 문제" />
      <Page>
        <p className="prose-q text-ink-2">여러 회차에 똑같이 나온 문제만 모았어요. 같은 문제는 하나만 나와요.</p>
        <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
          <span className="text-muted">출제 횟수</span>
          {Array.from({ length: Math.min(4, maxSeen - 1) }, (_, i) => i + 2).map((n) => (
            <button key={n} type="button" aria-pressed={min === n} onClick={() => setMin(n)} className={cx('min-h-10 rounded-full px-3.5 font-semibold', min === n ? 'bg-primary text-on-primary' : 'bg-surface text-ink-2')}>
              {n}회 이상
            </button>
          ))}
        </div>
        {list.length > 0 ? (
          <>
            <Link to={`/frequent/run?min=${min}`} className="prose-q mt-4 flex min-h-tap items-center justify-center rounded-2xl bg-primary text-lg font-semibold text-on-primary">
              {list.length}문제 풀기 <span className="ml-2 text-sm opacity-80">{accuracyOf(list, stats).acc !== null ? `정답률 ${accuracyOf(list, stats).acc}%` : ''}</span>
            </Link>
            <ul className="auto-cards mt-4">
              {list.slice(0, 60).map((q) => (
                <li key={q.id}>
                  <Link to={`/q/${q.id}`} className="block h-full rounded-card bg-surface p-card hover:bg-surface-2">
                    <p className="flex flex-wrap items-center gap-1.5 text-sm">
                      <SeenBadge n={q.seenIn.length} />
                      <span className="text-muted">{q.seenIn.map((e) => examTitle(e)).join(' · ')}</span>
                    </p>
                    <p className="mt-1 line-clamp-2">{q.stem}</p>
                  </Link>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <p className="mt-10 text-center text-muted">아직 여러 회차에 나온 문제가 없어요. 회차가 더 들어오면 모여요.</p>
        )}
      </Page>
    </>
  )
}

export function FrequentRun() {
  const pool = usePool()
  const [params] = useSearchParams()
  const min = Number(params.get('min') ?? 2)
  const ids = frequentList(pool, min).map((q) => q.id)
  return <RunList mode="frequent" ids={ids} title="자주 나온 문제" back="/frequent" top={<Chip><span className="rounded-full bg-primary-soft px-3 py-1">{min}회 이상 출제</span></Chip>} />
}

/* ───────── 하루 N문항 ───────── */

export function DailyRun() {
  const pool = usePool()
  const daily = useProgress((s) => s.daily)
  const setDaily = useProgress((s) => s.setDaily)
  const n = useProgress((s) => s.settings.dailyGoal)
  const today = dayKey()
  const ids = useMemo(() => {
    if (daily?.date === today && daily.ids.length) return daily.ids
    const st = useProgress.getState()
    const made = makeDaily(pool, st, n)
    queueMicrotask(() => setDaily({ date: today, ids: made }))
    return made
  }, [daily, today, pool, n, setDaily])
  const stats = useProgress.getState().stats
  const done = ids.filter((id) => stats[id]?.lastAt && dayKey(new Date(stats[id].lastAt)) === today).length
  return <RunList mode="daily" ids={ids} keepOrder title={`오늘의 ${ids.length}문항`} back="/" top={<Chip><span className="rounded-full bg-primary-soft px-3 py-1">오늘의 {ids.length}문항 · 오늘 푼 문제 {done}</span></Chip>} />
}

/* ───────── 오답노트 다시 풀기 ───────── */

export function ReviewRun() {
  const nav = useNavigate()
  const [params] = useSearchParams()
  const idsParam = params.get('ids') ?? ''
  const ids = useMemo(() => idsParam.split(',').filter(Boolean), [idsParam])
  const [summary, setSummary] = useState<QuizSummary | null>(null)
  if (!ids.length) return <Empty title="다시 풀 문제가 없어요" to="/review" cta="오답노트로" />
  if (summary) return <SummaryScreen title="오답노트 결과" s={summary} again="오답노트로" onAgain={() => nav('/review')} />
  return <QuizScreen key={idsParam} mode="review" ids={ids} title="오답노트 다시 풀기" onExit={(s) => (s.answered ? setSummary(s) : nav('/review'))} onFinish={setSummary} />
}

/** 한 문제부터 그 회차 이어 풀기 (검색·문제 보기에서) */
export function SingleRun() {
  const [params] = useSearchParams()
  const bank = useBank((s) => s.bank)
  const q = bank?.questions.find((x) => x.id === params.get('q'))
  const e = bank?.exams.find((x) => x.id === q?.exam?.id)
  if (!q || !e) return <Empty title="문제를 찾을 수 없어요" to="/search" cta="검색으로" />
  const all = pastIds(e, bank?.questions ?? [])
  const ids = all.slice(all.indexOf(q.id))
  return <RunList mode="single" ids={ids} keepOrder title={`${examTitle(e.id, e.round)} ${q.exam?.no}번부터`} back={`/q/${q.id}`} />
}
