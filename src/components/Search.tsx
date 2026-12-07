import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { useBank } from '../data/bank'
import { activeNoteIds } from '../logic/progress'
import { searchQuestions } from '../logic/search'
import { reviewOrder } from '../logic/select'
import { useProgress } from '../store/progress'
import { ChoiceCard } from './ChoiceCard'
import { ExplanationView } from './Explanation'
import { MemoField } from './MemoField'
import { QuestionBody } from './QuizScreen'
import { Badge, Button, Empty, OutBadge, Page, PageHeader, SeenBadge } from './ui'
import { sourceLabel, topicByKey } from '../data/topics'
import { useShowOut } from '../store/progress'


export function Search() {
  const all = useBank((s) => s.bank?.questions)
  const showOut = useShowOut()
  const questions = useMemo(() => (all ?? []).filter((q) => showOut || !q.outOfScope), [all, showOut])
  const [params] = useSearchParams()
  const [query, setQuery] = useState(() => params.get('q') ?? '')
  const results = useMemo(() => searchQuestions(questions, query), [questions, query])
  const stats = useProgress((s) => s.stats)
  return (
    <>
      <PageHeader title="문제 검색" />
      <Page>
        <input
          type="search"
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="낱말(예: 결합도, COCOMO) 또는 2026 2회 17"
          className="min-h-tap w-full rounded-2xl bg-surface px-5 text-lg outline-none placeholder:text-muted focus:ring-2 focus:ring-primary"
          aria-label="검색어"
        />
        {query && <p className="mt-2 text-sm text-muted">{results.length}개 찾음{!showOut && ' (2027 범위 밖 문제는 설정에서 켜면 함께 찾아요)'}</p>}
        <ul className="auto-cards mt-3">
          {results.slice(0, 100).map((q) => {
            const st = stats[q.id]
            return (
              <li key={q.id}>
                <Link to={`/q/${q.id}`} className="block h-full rounded-card bg-surface p-card hover:bg-surface-2">
                  <div className="flex flex-wrap items-center gap-1.5 text-sm">
                    <b>{sourceLabel(q)}</b>
                    <SeenBadge n={q.seenIn.length} />
                    {q.outOfScope && <OutBadge />}
                    {st && <Badge tone={st.lastCorrect ? 'ok' : 'bad'}>{st.lastCorrect ? '✓ 맞힘' : '✕ 틀림'}</Badge>}
                    {q.mismatch && <Badge tone="warn">PDF 정답과 다름</Badge>}
                  </div>
                  <p className="mt-1 line-clamp-3">{q.stem}</p>
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    <Badge tone="primary">{q.outOfScope ? '범위 밖' : `${q.subject}과목`} · {topicByKey(q.topic)?.name}</Badge>
                  </div>
                </Link>
              </li>
            )
          })}
        </ul>
      </Page>
    </>
  )
}

/** 문제 하나 보기 (검색·오답노트에서 열기): 정답·해설·메모·오답노트 넣기 */
export function QuestionDetail() {
  const { id } = useParams()
  const nav = useNavigate()
  const q = useBank((s) => (id ? s.byId.get(id) : undefined))
  const note = useProgress((s) => (id ? s.note[id] : undefined))
  const addNote = useProgress((s) => s.addNote)
  const removeNote = useProgress((s) => s.removeNote)
  const allNote = useProgress((s) => s.note)
  const byId = useBank((s) => s.byId)
  const [params] = useSearchParams()
  const fromReview = params.get('from') === 'review'
  const [show, setShow] = useState(false)
  if (!q) return <Empty title="문제를 찾을 수 없어요" to="/search" cta="검색으로" />
  return (
    <>
      <PageHeader title={sourceLabel(q)} back={fromReview ? '/review' : '/search'} />
      <Page>
        <div className="auto-cols">
          <div className="space-y-4">
            <QuestionBody q={q} />
            <div className="prose-q space-y-2.5">
              {q.choices.map((c) => (
                <ChoiceCard key={c.label} choice={c} mark={show ? (q.answer.includes(c.label) ? 'answer' : 'none') : 'none'} disabled />
              ))}
            </div>
            <div className="prose-q flex flex-wrap gap-2">
              <Button onClick={() => setShow(!show)}>{show ? '정답 숨기기' : '정답과 해설 보기'}</Button>
              {note && !note.graduatedAt && (
                <Button
                  onClick={() => {
                    // 오답노트 문제만, 이 문제부터 시작하고 나머지는 섞어서 (전체 문제로 넘어가지 않음)
                    const ordered = reviewOrder(activeNoteIds(allNote).filter((x) => byId.has(x)), q.id)
                    nav(`/review/run?ids=${ordered.join(',')}`)
                  }}
                >
                  오답노트 여기서부터 다시 풀기
                </Button>
              )}
              <Button tone="soft" onClick={() => nav(`/single?q=${q.id}`)}>
                이 세트 여기서부터 풀기
              </Button>
              {note && !note.graduatedAt ? (
                <Button tone="soft" onClick={() => removeNote(q.id)}>
                  오답노트에서 빼기
                </Button>
              ) : (
                <Button tone="soft" onClick={() => addNote(q.id)}>
                  + 오답노트에 넣기
                </Button>
              )}
            </div>
          </div>
          <div className="space-y-4">
            {show && (
              <div className="rounded-card bg-surface p-card">
                <ExplanationView q={q} />
              </div>
            )}
            <MemoField qid={q.id} />
          </div>
        </div>
      </Page>
    </>
  )
}
