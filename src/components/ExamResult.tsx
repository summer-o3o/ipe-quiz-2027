import { motion } from 'motion/react'
import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { useBank } from '../data/bank'
import type { Question } from '../data/schema'
import { formatKoreanDuration } from '../lib/hooks'
import { grade, markFor } from '../logic/grade'
import { examMessage } from '../logic/phrases'
import { useProgress } from '../store/progress'
import { accuracyBy, sessionTitle, type Accuracy } from '../logic/stats'
import { ChoiceCard } from './ChoiceCard'
import { ExplanationView } from './Explanation'
import { Confetti } from './Fun'
import { MemoField } from './MemoField'
import { QuestionBody } from './QuizScreen'
import { Badge, BoltIcon, Button, Card, CheckIcon, Empty, FlameIcon, OutBadge, PageHeader, Page, SeenBadge, XIcon } from './ui'
import { circ, sourceLabel, topicByKey } from '../data/topics'
import { gradeMock, gradePast, type GroupScore } from '../logic/exam'
import { cx } from '../lib/cx'


export function AccuracyBars({ rows, limit }: { rows: Accuracy[]; limit?: number }) {
  const list = limit ? rows.slice(0, limit) : rows
  return (
    <ul className="space-y-2.5">
      {list.map((r) => (
        <li key={r.key}>
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="min-w-0 truncate font-semibold">{r.key}</span>
            <span className="shrink-0 tabular-nums text-ink-2">
              {Math.round(r.rate * 100)}% <span className="text-muted">({r.correct}/{r.total})</span>
            </span>
          </div>
          <div className="mt-1 h-2 overflow-hidden rounded-full bg-surface-2">
            <div className={cx('h-full rounded-full', r.rate >= 0.6 ? 'bg-ok' : r.rate >= 0.4 ? 'bg-warn' : 'bg-bad')} style={{ width: `${Math.max(4, r.rate * 100)}%` }} />
          </div>
        </li>
      ))}
    </ul>
  )
}

/** 세션 결과 카드 (한 문제씩·유형별·오답노트) */
export function SessionCard({
  correct,
  total,
  bestCombo,
  xp,
  durationMs,
  noteAdded,
  graduated,
}: {
  correct: number
  total: number
  bestCombo: number
  xp: number
  durationMs: number
  noteAdded: number
  graduated?: number
}) {
  const rate = total ? Math.round((correct / total) * 100) : 0
  const items = [
    { label: '맞힌 문제', value: `${correct}/${total}` },
    { label: '정답률', value: `${rate}%` },
    { label: '최고 콤보', value: `${bestCombo}`, icon: <FlameIcon className="size-4 text-flame" /> },
    { label: '얻은 XP', value: `+${xp}`, icon: <BoltIcon className="size-4 text-primary" /> },
    { label: '걸린 시간', value: formatKoreanDuration(durationMs) },
    { label: '오답노트', value: `${noteAdded}개 추가` },
    ...(graduated ? [{ label: '졸업', value: `${graduated}문제` }] : []),
  ]
  return (
    <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }} className="rounded-card bg-primary-soft p-card">
      <p className="text-sm font-bold text-primary">세션 결과</p>
      <dl className="mt-3 grid grid-cols-[repeat(auto-fit,minmax(min(100%,8.5rem),1fr))] gap-3">
        {items.map((it) => (
          <div key={it.label} className="rounded-2xl bg-bg p-3">
            <dt className="text-xs font-semibold text-muted">{it.label}</dt>
            <dd className="mt-0.5 inline-flex items-center gap-1 text-xl font-extrabold tabular-nums">
              {it.icon}
              {it.value}
            </dd>
          </div>
        ))}
      </dl>
    </motion.div>
  )
}

/** 결과 화면의 문제 하나 (펼치면 정답·해설·오답 이유) */
export function ReviewItem({ q, picked, n }: { q: Question; picked: string[]; n: number }) {
  const [open, setOpen] = useState(false)
  const g = grade(q.answer, picked)
  const note = useProgress((s) => s.note[q.id])
  const addNote = useProgress((s) => s.addNote)
  return (
    <li className="rounded-card bg-surface">
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="flex w-full items-start gap-3 p-card text-left">
        <span className={cx('grid size-8 shrink-0 place-items-center rounded-full text-white', g.correct ? 'bg-ok' : 'bg-bad')} aria-label={g.correct ? '맞음' : '틀림'}>
          {g.correct ? <CheckIcon className="size-5" /> : <XIcon className="size-5" />}
        </span>
        <span className="min-w-0 flex-1">
          <span className="text-sm font-semibold text-muted">
            {n}번 · {sourceLabel(q)} · {g.correct ? '맞음' : picked.length ? `내 답 ${picked.map(circ).join(', ')} → 정답 ${circ(q.answer[0])}` : `안 풂 → 정답 ${circ(q.answer[0])}`}
          </span>
          <span className="mt-1 line-clamp-2 block">{q.stem}</span>
          <span className="mt-1.5 flex flex-wrap gap-1">
            {q.mismatch && <Badge tone="warn">PDF 정답과 다름</Badge>}
            {q.outOfScope ? <OutBadge /> : <Badge>{q.subject}과목 {topicByKey(q.topic)?.name}</Badge>}
            <SeenBadge n={q.seenIn.length} />
          </span>
        </span>
        <span className="shrink-0 text-sm text-muted">{open ? '접기' : '해설'}</span>
      </button>
      {open && (
        <div className="space-y-4 px-card pb-card">
          <QuestionBody q={q} />
          <div className="prose-q space-y-2.5">
            {q.choices.map((c) => (
              <ChoiceCard key={c.label} choice={c} mark={markFor(c.label, q.answer, picked, true)} disabled />
            ))}
          </div>
          <div className="rounded-2xl bg-bg p-4">
            <ExplanationView q={q} picked={picked} />
          </div>
          <div className="prose-q flex flex-wrap items-center gap-2">
            {note && !note.graduatedAt ? (
              <Badge tone="primary">📒 오답노트에 있어요</Badge>
            ) : (
              <Button tone="soft" onClick={() => addNote(q.id)}>
                + 오답노트에 넣기
              </Button>
            )}
          </div>
          <div className="prose-q">
            <MemoField qid={q.id} />
          </div>
        </div>
      )}
    </li>
  )
}


/** 과목별 점수 막대 (40점 과락선 표시) */
export function SubjectScores({ groups }: { groups: GroupScore[] }) {
  return (
    <ul className="space-y-3">
      {groups.map((g) => (
        <li key={g.key}>
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="min-w-0 truncate font-semibold">{g.name}</span>
            <span className={cx('shrink-0 tabular-nums font-bold', g.fail ? 'text-bad-ink' : 'text-ink')}>
              {g.score}점 <span className="font-normal text-muted">({g.correct}/{g.total})</span> {g.fail && '과락'}
            </span>
          </div>
          <div className="relative mt-1 h-2.5 overflow-hidden rounded-full bg-surface-2">
            <div className={cx('h-full rounded-full', g.fail ? 'bg-bad' : g.score >= 60 ? 'bg-ok' : 'bg-warn')} style={{ width: `${Math.max(3, g.score)}%` }} />
            <span className="absolute inset-y-0 left-[40%] w-0.5 bg-ink/40" aria-hidden />
          </div>
        </li>
      ))}
      <li className="text-xs text-muted">세로선 = 과락선 40점 · 과목마다 40점 이상 + 평균 60점 이상이면 합격</li>
    </ul>
  )
}

/** 실전 모의고사·연도별 시험 결과 */
export function ExamResult() {
  const { id } = useParams()
  const nav = useNavigate()
  const rec = useProgress((s) => s.sessions.find((x) => x.id === id))
  const byId = useBank((s) => s.byId)
  const [filter, setFilter] = useState<'wrong' | 'all'>('wrong')

  const rows = useMemo(() => {
    if (!rec) return []
    return rec.qids
      .map((qid, i) => ({ q: byId.get(qid), picked: rec.answers[qid] ?? [], n: i + 1 }))
      .filter((r): r is { q: Question; picked: string[]; n: number } => !!r.q)
  }, [rec, byId])
  const eg = useMemo(() => {
    const qs = rows.map((r) => r.q)
    return rec?.kind === 'past' ? gradePast(qs, rec.answers) : gradeMock(qs, rec?.answers ?? {})
  }, [rows, rec])
  const byTopic = useMemo(() => accuracyBy(rows.map((r) => ({ keys: [topicByKey(r.q.topic)?.name ?? r.q.topic], correct: grade(r.q.answer, r.picked).correct }))), [rows])

  if (!rec) return <Empty title="결과를 찾을 수 없어요" to="/" cta="홈으로" />
  const list = filter === 'wrong' ? rows.filter((r) => !grade(r.q.answer, r.picked).correct) : rows
  const outCount = rows.filter((r) => r.q.outOfScope).length

  return (
    <>
      <PageHeader title={`${sessionTitle(rec)} 결과`} back="/" />
      <Page>
        <div className="auto-cols">
          <div className="space-y-4">
            <Card className="text-center">
              <p className="text-sm font-semibold text-muted">평균 점수</p>
              <p className="text-4xl font-extrabold tabular-nums">{eg.average}점</p>
              <p className={cx('mt-2 inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 font-bold', eg.passed ? 'bg-ok-soft text-ok-ink' : 'bg-bad-soft text-bad-ink')}>
                {eg.passed ? <CheckIcon className="size-4" /> : <XIcon className="size-4" />}
                {eg.passed ? '합격' : eg.cutoff ? '불합격 (과락)' : '불합격 (평균 60점 미만)'}
              </p>
              <p className="mt-3 text-ink-2">{examMessage(eg.average, 60)}</p>
              <dl className="mt-4 grid grid-cols-3 gap-2 text-sm">
                <div className="rounded-2xl bg-bg p-3">
                  <dt className="text-muted">맞힌 수</dt>
                  <dd className="text-lg font-bold">
                    {eg.correct}/{eg.total}
                  </dd>
                </div>
                <div className="rounded-2xl bg-bg p-3">
                  <dt className="text-muted">걸린 시간</dt>
                  <dd className="text-lg font-bold">{formatKoreanDuration(rec.durationMs)}</dd>
                </div>
                <div className="rounded-2xl bg-bg p-3">
                  <dt className="text-muted">오답노트</dt>
                  <dd className="text-lg font-bold">+{rec.noteAdded}</dd>
                </div>
              </dl>
              {eg.passed && <Confetti fire={1} />}
            </Card>
            <Card>
              <p className="mb-3 font-bold">{'과목별 점수'}</p>
              <SubjectScores groups={eg.groups} />
              {rec.kind === 'past' && outCount > 0 && <p className="mt-2 text-xs text-muted">2027 범위 밖 문제 {outCount}개도 원래 시험처럼 채점에 넣었어요.</p>}
            </Card>
            <Card>
              <p className="mb-3 font-bold">유형별 정답률 <span className="text-sm font-normal text-muted">(약한 유형이 위)</span></p>
              <AccuracyBars rows={byTopic} limit={12} />
            </Card>
            <div className="flex gap-2">
              <Button tone="soft" className="flex-1" onClick={() => nav('/')}>
                홈으로
              </Button>
              <Link to="/review" className="inline-flex min-h-11 flex-1 items-center justify-center rounded-2xl bg-primary px-4 text-sm font-semibold text-on-primary">
                오답노트 보기
              </Link>
            </div>
          </div>
          <section aria-label="문제별 정답과 해설">
            <div className="sticky top-16 z-10 flex gap-2 bg-bg py-2" role="tablist">
              {(['wrong', 'all'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  role="tab"
                  aria-selected={filter === f}
                  onClick={() => setFilter(f)}
                  className={cx('min-h-11 flex-1 rounded-2xl text-sm font-bold', filter === f ? 'bg-ink text-bg' : 'bg-surface text-ink-2')}
                >
                  {f === 'wrong' ? `틀린 문제만 (${rows.filter((r) => !grade(r.q.answer, r.picked).correct).length})` : `전체 보기 (${rows.length})`}
                </button>
              ))}
            </div>
            <ol className="mt-2 space-y-3">
              {list.map((r) => (
                <ReviewItem key={r.q.id} q={r.q} picked={r.picked} n={r.n} />
              ))}
            </ol>
            {list.length === 0 && <p className="mt-6 text-center text-muted">틀린 문제가 없어요. 완벽해요!</p>}
          </section>
        </div>
      </Page>
    </>
  )
}
