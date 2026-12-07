import { useMemo } from 'react'
import { useBank } from '../data/bank'
import { subjectLabel, topicByKey } from '../data/topics'
import { dayKey, streakDays } from '../logic/progress'
import { useProgress } from '../store/progress'
import { useNow } from '../lib/hooks'
import { AccuracyBars } from './ExamResult'
import { accuracyBy, examTitle, sessionTitle } from '../logic/stats'
import { Card, Page, PageHeader } from './ui'

/** 기록: 날짜별 푼 수·정답률, 시험 점수 추이, 과목·유형·연도별 정답률 (약한 분야가 위) */
export function Stats() {
  const days = useProgress((s) => s.days)
  const stats = useProgress((s) => s.stats)
  const sessions = useProgress((s) => s.sessions)
  const xpTotal = useProgress((s) => s.xpTotal)
  const pass = 60
  const byId = useBank((s) => s.byId)

  const now = useNow()
  const last14 = useMemo(() => {
    const out = []
    const d = new Date(now)
    for (let i = 13; i >= 0; i--) {
      const x = new Date(d.getFullYear(), d.getMonth(), d.getDate() - i)
      const k = dayKey(x)
      out.push({ k, label: `${x.getMonth() + 1}/${x.getDate()}`, ...(days[k] ?? { answered: 0, correct: 0, xp: 0, goalBonus: false }) })
    }
    return out
  }, [days, now])
  const maxAns = Math.max(10, ...last14.map((d) => d.answered))

  const { bySubj, byTopic, byYear } = useMemo(() => {
    const items = Object.entries(stats).flatMap(([id, st]) => {
      const q = byId.get(id)
      if (!q) return []
      return Array.from({ length: st.seen }, (_, i) => ({ q, correct: i < st.correct }))
    })
    return {
      bySubj: accuracyBy(items.map((it) => ({ keys: [subjectLabel(it.q.outOfScope ? 0 : it.q.subject)], correct: it.correct }))),
      byTopic: accuracyBy(items.map((it) => ({ keys: [`${it.q.outOfScope ? '범위 밖' : `${it.q.subject}과목`} · ${topicByKey(it.q.topic)?.name ?? it.q.topic}`], correct: it.correct }))),
      byYear: accuracyBy(items.map((it) => ({ keys: it.q.exam ? [examTitle(it.q.exam.id, it.q.exam.round)] : ['주제별 모음'], correct: it.correct }))),
    }
  }, [stats, byId])

  const examRecs = sessions
  const totalAns = Object.values(days).reduce((a, d) => a + d.answered, 0)
  const totalCor = Object.values(days).reduce((a, d) => a + d.correct, 0)

  return (
    <>
      <PageHeader title="기록" />
      <Page>
        <div className="auto-cards">
          {[
            ['푼 문제', `${totalAns}`],
            ['정답률', totalAns ? `${Math.round((totalCor / totalAns) * 100)}%` : '-'],
            ['연속 공부', `${streakDays(days)}일`],
            ['누적 XP', xpTotal.toLocaleString()],
          ].map(([k, v]) => (
            <Card key={k}>
              <p className="text-sm text-muted">{k}</p>
              <p className="text-2xl font-extrabold tabular-nums">{v}</p>
            </Card>
          ))}
        </div>

        <div className="auto-cols mt-4">
          <Card>
            <p className="font-bold">최근 14일</p>
            <p className="text-sm text-muted">막대 = 푼 문제 수, 숫자 = 정답률</p>
            <div className="mt-4 grid h-44 grid-cols-14 items-end gap-1" role="img" aria-label="최근 14일 푼 문제 수">
              {last14.map((d) => (
                <div key={d.k} className="flex h-full flex-col items-center justify-end gap-1">
                  <span className="text-[0.62rem] tabular-nums text-muted">{d.answered ? `${Math.round((d.correct / d.answered) * 100)}` : ''}</span>
                  <div className="w-full rounded-t-md bg-primary" style={{ height: `${(d.answered / maxAns) * 100}%`, minHeight: d.answered ? 4 : 0 }} title={`${d.label} ${d.answered}문제`} />
                </div>
              ))}
            </div>
            <div className="mt-1 grid grid-cols-14 gap-1 text-center text-[0.6rem] text-muted">
              {last14.map((d, i) => (
                <span key={d.k}>{i % 2 === 1 ? d.label : ''}</span>
              ))}
            </div>
            <table className="mt-4 w-full text-sm">
              <thead className="text-left text-muted">
                <tr>
                  <th className="py-1 font-semibold">날짜</th>
                  <th className="font-semibold">푼 수</th>
                  <th className="font-semibold">정답률</th>
                  <th className="font-semibold">XP</th>
                </tr>
              </thead>
              <tbody>
                {last14
                  .filter((d) => d.answered)
                  .reverse()
                  .map((d) => (
                    <tr key={d.k} className="border-t border-line">
                      <td className="py-1.5">{d.label}</td>
                      <td className="tabular-nums">{d.answered}</td>
                      <td className="tabular-nums">{Math.round((d.correct / d.answered) * 100)}%</td>
                      <td className="tabular-nums">{d.xp}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </Card>

          <Card>
            <p className="font-bold">시험 점수 추이 (모의고사·연도별)</p>
            {examRecs.length === 0 ? (
              <p className="mt-2 text-sm text-muted">실전 모의고사나 연도별 시험을 풀면 여기에 점수가 쌓여요.</p>
            ) : (
              <>
                <svg viewBox="0 0 300 120" className="mt-3 w-full" role="img" aria-label="실전 점수 추이">
                  <line x1="0" x2="300" y1={120 - (pass / 100) * 110} y2={120 - (pass / 100) * 110} className="stroke-ok" strokeDasharray="4 4" strokeWidth="1.5" />
                  <polyline
                    fill="none"
                    className="stroke-primary"
                    strokeWidth="3"
                    strokeLinejoin="round"
                    points={examRecs.map((r, i) => `${examRecs.length === 1 ? 150 : (i / (examRecs.length - 1)) * 290 + 5},${120 - (r.score / 100) * 110}`).join(' ')}
                  />
                  {examRecs.map((r, i) => (
                    <circle key={r.id} cx={examRecs.length === 1 ? 150 : (i / (examRecs.length - 1)) * 290 + 5} cy={120 - (r.score / 100) * 110} r="4" className="fill-primary" />
                  ))}
                </svg>
                <p className="text-xs text-muted">점선 = 평균 60점 (과목마다 40점 이상도 넘어야 합격)</p>
                <ul className="mt-3 space-y-1.5 text-sm">
                  {[...examRecs].reverse().map((r) => (
                    <li key={r.id} className="flex justify-between gap-2 border-t border-line pt-1.5">
                      <span>{sessionTitle(r)}</span>
                      <span className="tabular-nums">
                        <b className={r.passed ? 'text-ok-ink' : 'text-bad-ink'}>{r.score}점 {r.passed ? '합격' : '불합격'}</b> <span className="text-muted">{new Date(r.finishedAt).toLocaleDateString('ko-KR')}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </Card>

          <Card>
            <p className="mb-3 font-bold">과목별 정답률 <span className="text-sm font-normal text-muted">(40% 아래면 과락 위험)</span></p>
            {bySubj.length ? <AccuracyBars rows={bySubj} /> : <p className="text-sm text-muted">아직 기록이 없어요.</p>}
          </Card>
          <Card>
            <p className="mb-3 font-bold">유형별 정답률 <span className="text-sm font-normal text-muted">(약한 유형이 위)</span></p>
            {byTopic.length ? <AccuracyBars rows={byTopic} limit={20} /> : <p className="text-sm text-muted">아직 기록이 없어요.</p>}
          </Card>
          <Card>
            <p className="mb-3 font-bold">연도별 정답률 <span className="text-sm font-normal text-muted">(약한 회차가 위)</span></p>
            {byYear.length ? <AccuracyBars rows={byYear} /> : <p className="text-sm text-muted">아직 기록이 없어요.</p>}
          </Card>
        </div>
      </Page>
    </>
  )
}
