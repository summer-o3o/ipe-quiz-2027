import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { useBank } from '../data/bank'
import type { Question } from '../data/schema'
import { formatDate } from '../lib/hooks'
import { circ, sourceLabel, subjectLabel, topicByKey, TOPICS } from '../data/topics'
import { activeNoteIds, graduatedNoteIds, type NoteEntry } from '../logic/progress'
import { reviewOrder } from '../logic/select'
import { useProgress, useShowOut } from '../store/progress'
import { Badge, Button, OutBadge, Page, PageHeader, SeenBadge } from './ui'
import { cx } from '../lib/cx'

type Sort = 'count' | 'recent' | 'subject' | 'topic'

function NoteRow({ q, e, memo, onStart }: { q: Question; e: NoteEntry; memo?: string; onStart?: () => void }) {
  const remove = useProgress((s) => s.removeNote)
  return (
    <li className="rounded-card bg-surface p-card">
      {/* 풀 문제: 누르면 이 문제부터 바로 오답노트 풀이. 졸업한 문제: 문제 보기 */}
      <Link
        to={onStart ? '#' : `/q/${q.id}?from=review`}
        onClick={(ev) => {
          if (!onStart) return
          ev.preventDefault()
          onStart()
        }}
        className="block"
        aria-label={onStart ? `${sourceLabel(q)}부터 오답노트 풀기` : undefined}
      >
        <div className="flex flex-wrap items-center gap-1.5 text-sm">
          <span className="font-bold">{sourceLabel(q)}</span>
          <SeenBadge n={q.seenIn.length} />
          {q.outOfScope && <OutBadge />}
          {e.graduatedAt ? (
            <Badge tone="ok">🎓 {formatDate(e.graduatedAt)} 졸업</Badge>
          ) : (
            <>
              <Badge tone="bad">✕ {e.wrongCount}번 틀림</Badge>
              {e.streak > 0 && <Badge tone="ok">연속 정답 {e.streak}/2</Badge>}
              {e.manual && <Badge tone="primary">직접 넣음</Badge>}
            </>
          )}
          <span className="text-muted">마지막 {formatDate(e.lastAt)}</span>
        </div>
        <p className="mt-1.5 line-clamp-2">{q.stem}</p>
        <div className="mt-1.5 flex flex-wrap gap-1 text-xs">
          <Badge tone="primary">{q.outOfScope ? '범위 밖' : `${q.subject}과목`} · {topicByKey(q.topic)?.name}</Badge>
        </div>
        {e.wrongPicks.length > 0 && (
          <p className="mt-1.5 text-sm text-bad-ink">
            내가 고른 오답: {e.wrongPicks.filter((p) => p.length).map((p) => p.map(circ).join('+')).join(', ') || '안 풂'} · 정답 {circ(q.answer[0])}
          </p>
        )}
        {memo && <p className="mt-1.5 rounded-xl bg-bg px-3 py-2 text-sm">📝 {memo}</p>}
      </Link>
      {!e.graduatedAt && (
        <button type="button" onClick={() => remove(q.id)} className="mt-2 min-h-11 text-sm font-semibold text-muted underline-offset-2 hover:underline">
          오답노트에서 빼기
        </button>
      )}
    </li>
  )
}

/** 오답노트: 정렬(많이 틀린 순·최근 순·과목별·유형별), 다시 풀기(맞힐 때까지: 2번 연속 맞히면 졸업), 졸업한 문제 */
export function WrongNote() {
  const nav = useNavigate()
  const byId = useBank((s) => s.byId)
  const note = useProgress((s) => s.note)
  const memos = useProgress((s) => s.memos)
  const [tab, setTab] = useState<'active' | 'grad'>('active')
  const [sort, setSort] = useState<Sort>('count')
  const showOut = useShowOut()
  const inScope = (id: string) => byId.has(id) && (showOut || !byId.get(id)!.outOfScope)
  const activeAll = activeNoteIds(note).filter((id) => byId.has(id))
  const gradAll = graduatedNoteIds(note).filter((id) => byId.has(id))
  const ids = (tab === 'active' ? activeAll : gradAll).filter(inScope)
  const rows = ids.map((id) => ({ q: byId.get(id)!, e: note[id] }))
  if (sort === 'count') rows.sort((a, b) => b.e.wrongCount - a.e.wrongCount || b.e.lastAt.localeCompare(a.e.lastAt))
  else rows.sort((a, b) => b.e.lastAt.localeCompare(a.e.lastAt))

  const groups = (() => {
    if (sort === 'subject') {
      return [1, 2, 3, 4, 0].map((n) => [subjectLabel(n), rows.filter((row) => (row.q.outOfScope ? 0 : row.q.subject) === n)] as [string, typeof rows]).filter(([, list]) => list.length > 0)
    }
    if (sort !== 'topic') return null
    return TOPICS.map((t) => [`${t.subject ? `${t.subject}과목 · ` : ''}${t.name}`, rows.filter((row) => row.q.topic === t.key)] as [string, typeof rows]).filter(([, list]) => list.length > 0)
  })()

  const startReview = (list: string[], first?: string) => nav(`/review/run?ids=${reviewOrder(list, first).join(',')}`)
  const activeIds = activeAll.filter(inScope)
  const startFrom = (qid: string) => (tab === 'active' ? () => startReview(activeIds, qid) : undefined)

  return (
    <>
      <PageHeader title="오답노트" />
      <Page>
        <div className="flex gap-2" role="tablist">
          {(
            [
              ['active', `풀 문제 ${activeIds.length}`],
              ['grad', `졸업 ${gradAll.filter(inScope).length}`],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={tab === k}
              onClick={() => setTab(k)}
              className={cx('min-h-11 flex-1 rounded-2xl text-sm font-bold', tab === k ? 'bg-ink text-bg' : 'bg-surface text-ink-2')}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
          <span className="text-muted">정렬</span>
          {(
            [
              ['count', '많이 틀린 순'],
              ['recent', '최근 순'],
              ['subject', '과목별'],
              ['topic', '유형별'],
            ] as const
          ).map(([k, label]) => (
            <button key={k} type="button" onClick={() => setSort(k)} aria-pressed={sort === k} className={cx('min-h-10 rounded-full px-3.5 font-semibold', sort === k ? 'bg-primary text-on-primary' : 'bg-surface text-ink-2')}>
              {label}
            </button>
          ))}
        </div>

        {tab === 'active' && rows.length > 0 && (
          <div className="prose-q mt-4">
            <Button big onClick={() => startReview(rows.map((r) => r.q.id))}>
              오답노트 {rows.length}문제 다시 풀기
            </Button>
            <p className="mt-2 text-center text-sm text-muted">문제를 누르면 그 문제부터 바로 풀어요 · 2번 연속 맞히면 졸업해요</p>
          </div>
        )}

        {rows.length === 0 && (
          <p className="mt-10 text-center text-muted">{tab === 'active' ? '오답노트가 비어 있어요. 틀린 문제는 자동으로 여기에 모여요.' : '아직 졸업한 문제가 없어요.'}</p>
        )}

        {groups ? (
          <div className="mt-4 space-y-6">
            {groups.map(([svc, list]) => (
              <section key={svc}>
                <div className="mb-2 flex items-center justify-between">
                  <h2 className="font-bold">
                    {svc} <span className="text-muted">{list.length}</span>
                  </h2>
                  {tab === 'active' && (
                    <button type="button" className="min-h-10 text-sm font-semibold text-primary" onClick={() => startReview(list.map((r) => r.q.id))}>
                      이것만 다시 풀기
                    </button>
                  )}
                </div>
                <ul className="auto-cards">
                  {list.map(({ q, e }) => (
                    <NoteRow key={q.id} q={q} e={e} memo={memos[q.id]} onStart={startFrom(q.id)} />
                  ))}
                </ul>
              </section>
            ))}
          </div>
        ) : (
          <ul className="auto-cards mt-4">
            {rows.map(({ q, e }) => (
              <NoteRow key={q.id} q={q} e={e} memo={memos[q.id]} onStart={startFrom(q.id)} />
            ))}
          </ul>
        )}
      </Page>
    </>
  )
}
