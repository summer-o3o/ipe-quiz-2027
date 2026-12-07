import { useMemo } from 'react'
import { Link } from 'react-router'
import { useBank } from '../data/bank'
import { SUBJECTS } from '../data/topics'
import { formatDuration, useNow } from '../lib/hooks'
import { activeNoteIds, dayKey, streakDays } from '../logic/progress'
import { todayStat, useProgress } from '../store/progress'
import { SwipeResume } from './SwipeResume'
import { sessionTitle } from '../logic/stats'
import { accuracyOf, daysUntil, frequentList, subjectRisk, usePool } from '../logic/pools'
import { BoltIcon, Card, ChevronRight, FlameIcon, GoalRing } from './ui'
import { cx } from '../lib/cx'

function ModeCard({ to, title, desc, tone, children }: { to: string; title: string; desc: string; tone: string; children?: React.ReactNode }) {
  return (
    <Link to={to} className="flex min-h-tap w-full items-center gap-3 rounded-card bg-surface p-card text-left transition hover:bg-surface-2 active:scale-[0.99]">
      <span className={cx('grid size-12 shrink-0 place-items-center rounded-2xl text-lg font-black', tone)} aria-hidden>
        {children}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-lg font-bold">{title}</span>
        <span className="block text-sm text-muted">{desc}</span>
      </span>
      <ChevronRight className="size-5 shrink-0 text-muted" />
    </Link>
  )
}

export function Home() {
  const bank = useBank((s) => s.bank)
  const days = useProgress((s) => s.days)
  const xpTotal = useProgress((s) => s.xpTotal)
  const settings = useProgress((s) => s.settings)
  const note = useProgress((s) => s.note)
  const stats = useProgress((s) => s.stats)
  const activeExam = useProgress((s) => s.activeExam)
  const setActiveExam = useProgress((s) => s.setActiveExam)
  const daily = useProgress((s) => s.daily)
  const pool = usePool()
  const today = todayStat(days)
  const streak = streakDays(days)
  const noteCount = activeNoteIds(note).length
  const now = new Date(useNow())
  const dday = settings.examDate ? daysUntil(settings.examDate, now) : null
  const freq = frequentList(pool).length

  const subj = useMemo(
    () =>
      SUBJECTS.map((s) => {
        const qs = pool.filter((q) => q.subject === s.no && !q.outOfScope)
        const tries = qs.reduce((n, q) => n + (stats[q.id]?.seen ?? 0), 0)
        const { acc } = accuracyOf(qs, stats)
        return { s, total: qs.length, tries, acc, risk: subjectRisk(acc, tries) }
      }),
    [pool, stats],
  )
  const risky = subj.filter((x) => x.risk === 'risk')
  const dailyDone = daily?.date === dayKey(now) ? daily.ids.filter((id) => stats[id] && dayKey(new Date(stats[id].lastAt)) === dayKey(now)).length : 0

  return (
    <main className="mx-auto w-full max-w-[min(100%,90rem)] flex-1 px-gutter pb-32 pt-safe">
      <header className="flex items-end justify-between gap-3 py-5">
        <div>
          <p className="text-sm font-semibold text-muted">
            {now.getMonth() + 1}월 {now.getDate()}일 · 정보처리기사 필기
          </p>
          <h1 className="text-2xl font-extrabold">정처기 필기 2027</h1>
        </div>
        <Link to="/search" className="rounded-2xl bg-surface px-4 py-2.5 text-sm font-semibold" aria-label="문제 검색">
          검색
        </Link>
      </header>

      <div className="auto-cols">
        <div className="space-y-4">
          <Card>
            <div className="flex items-center gap-card">
              <GoalRing value={today.answered} goal={settings.dailyGoal} size="clamp(6rem, 4.8rem + 5vw, 8.5rem)">
                <span className="block text-2xl font-extrabold tabular-nums">{today.answered}</span>
                <span className="text-xs text-muted">/ {settings.dailyGoal}문제</span>
              </GoalRing>
              <div className="min-w-0 flex-1">
                {dday !== null ? (
                  <p className="text-sm font-bold text-primary" data-dday>
                    시험 {dday > 0 ? `D-${dday}` : dday === 0 ? 'D-DAY' : `D+${-dday}`} · {settings.examDate}
                  </p>
                ) : (
                  <Link to="/settings" className="text-sm font-semibold text-muted underline-offset-2 hover:underline">
                    시험일을 넣으면 D-day가 보여요
                  </Link>
                )}
                <p className="text-xl font-extrabold">{today.answered >= settings.dailyGoal ? '오늘 목표 달성! 🎉' : `오늘 ${settings.dailyGoal - today.answered}문제 남았어요`}</p>
                <p className="mt-1 text-sm text-ink-2">정답률 {today.answered ? Math.round((today.correct / today.answered) * 100) : 0}%</p>
              </div>
            </div>
            <div className="mt-4 grid grid-cols-3 gap-2">
              <div className="rounded-2xl bg-bg p-3">
                <p className="text-xs text-muted">연속 공부</p>
                <p className="inline-flex items-center gap-1 text-lg font-extrabold text-flame">
                  <FlameIcon className="size-5" />
                  {streak}일
                </p>
              </div>
              <div className="rounded-2xl bg-bg p-3">
                <p className="text-xs text-muted">오늘 XP</p>
                <p className="inline-flex items-center gap-1 text-lg font-extrabold text-primary">
                  <BoltIcon className="size-5" />
                  {today.xp}
                </p>
              </div>
              <div className="rounded-2xl bg-bg p-3">
                <p className="text-xs text-muted">누적 XP</p>
                <p className="text-lg font-extrabold tabular-nums">{xpTotal.toLocaleString()}</p>
              </div>
            </div>
          </Card>

          {activeExam && (
            <section aria-label="이어 풀기" className="space-y-2">
              <SwipeResume to="/exam/run" name={sessionTitle(activeExam)} onDelete={() => setActiveExam(undefined)} className="bg-primary text-on-primary">
                <span className="min-w-0 flex-1">
                  <span className="block text-sm opacity-80">이어 풀기</span>
                  <span className="block text-lg font-bold">
                    {sessionTitle(activeExam)} · {Object.values(activeExam.answers).filter((a) => a.length).length}/{activeExam.qids.length}
                  </span>
                  <span className="block text-sm opacity-80">남은 시간 {formatDuration(activeExam.remainingMs)}</span>
                </span>
                <ChevronRight className="size-6" />
              </SwipeResume>
              <p className="text-center text-xs text-muted">이어 풀기 카드를 왼쪽으로 밀면 지울 수 있어요</p>
            </section>
          )}

          <section aria-label="모드" className="auto-cards">
            <ModeCard to="/daily" title={`하루 ${settings.dailyGoal}문항`} desc={dailyDone ? `오늘 ${dailyDone}문제 풂 · 오답·안 푼 문제 위주` : '오답·안 푼 문제 위주로 골라 줘요'} tone="bg-ok text-white">
              {settings.dailyGoal}
            </ModeCard>
            <ModeCard to="/exam" title="실전 모의고사" desc={`4과목 80문항 · ${settings.examMinutes}분 · 과락·합격 판정`} tone="bg-ink text-bg">
              80
            </ModeCard>
            <ModeCard to="/year" title="회차별 풀기" desc={`모의고사 ${bank?.exams.length ?? 0}회 · 세트 그대로`} tone="bg-primary text-on-primary">
              {bank?.exams.length ?? 0}
            </ModeCard>
            <ModeCard to="/topic" title="유형별 풀기" desc="과목 → 주요항목 골라서" tone="bg-primary-soft text-primary">
              4
            </ModeCard>
            <ModeCard to="/theme" title="주제별 풀기" desc="계산 · 코드 · 잘못된 문장 · 키워드 · 종류·순서" tone="bg-warn-soft text-warn-ink">
              5
            </ModeCard>
            {freq > 0 && (
            <ModeCard to="/frequent" title="자주 나온 문제" desc={freq ? `여러 회차에 나온 ${freq}문제` : '회차가 쌓이면 모여요'} tone="bg-surface-2 text-ink">
              {freq}
            </ModeCard>
            )}
            <ModeCard to="/review" title="오답노트" desc={noteCount ? `${noteCount}문제 · 2번 연속 맞히면 졸업` : '틀린 문제가 모여요'} tone="bg-bad text-white">
              {noteCount}
            </ModeCard>
          </section>
        </div>

        <div className="space-y-4">
          {risky.length > 0 && (
            <div className="rounded-card bg-bad-soft p-card text-bad-ink" role="alert" data-cutoff-warn>
              <p className="font-bold">⚠ 과락 위험 과목</p>
              <p className="mt-1 text-sm">
                {risky.map((x) => `${x.s.short} ${x.s.name} ${x.acc}%`).join(' · ')} — 40% 아래면 과락이에요. 유형별 풀기로 먼저 채워요.
              </p>
            </div>
          )}
          <Card>
            <div className="mb-3 flex items-center justify-between">
              <p className="font-bold">과목별 정답률</p>
              <Link to="/stats" className="text-sm font-semibold text-primary">
                기록 보기
              </Link>
            </div>
            <ul className="space-y-3">
              {subj.map(({ s, total, acc, risk, tries }) => (
                <li key={s.no}>
                  <Link to={`/topic/run?s=${s.no}`} className="block">
                    <div className="flex items-baseline justify-between gap-3 text-sm">
                      <span className="min-w-0 truncate font-semibold">
                        {s.short} {s.name}
                      </span>
                      <span className={cx('shrink-0 tabular-nums', risk === 'risk' ? 'font-bold text-bad-ink' : 'text-ink-2')}>
                        {acc === null ? `${total}문제 · 아직 안 풂` : `${acc}% (${tries}번 풂)`}
                        {risk === 'risk' && ' 과락 위험'}
                      </span>
                    </div>
                    <div className="relative mt-1 h-2 overflow-hidden rounded-full bg-surface-2">
                      {acc !== null && <div className={cx('h-full rounded-full', acc >= 60 ? 'bg-ok' : acc >= 40 ? 'bg-warn' : 'bg-bad')} style={{ width: `${Math.max(4, acc)}%` }} />}
                      <span className="absolute inset-y-0 left-[40%] w-0.5 bg-ink/30" aria-hidden />
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-xs text-muted">세로선 = 과락선 40% · 5번 이상 푼 과목만 과락 위험을 판단해요</p>
          </Card>
          <Card className="text-sm text-ink-2">
            <p className="font-bold text-ink">문제 준비 현황</p>
            <p className="mt-1">
              {bank?.questions.length ?? 0}문제 · {bank?.exams.map((e) => `${e.year}년 ${e.round}회`).join(', ')}
            </p>
            <p className="mt-1">2027 범위 밖 {bank?.questions.filter((q) => q.outOfScope).length ?? 0}문제는 {settings.showOutOfScope ? '보이게 해 두었어요' : '숨겨 두었어요 (설정에서 켜기)'}</p>
          </Card>
        </div>
      </div>
    </main>
  )
}
