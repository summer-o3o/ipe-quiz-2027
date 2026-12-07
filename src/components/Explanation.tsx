import type { Question } from '../data/schema'
import { circ, sourceLabel, subjectLabel, THEME_INFO, topicByKey } from '../data/topics'
import { grade } from '../logic/grade'
import { examTitle } from '../logic/stats'
import { Badge, OutBadge, SeenBadge } from './ui'
import { cx } from '../lib/cx'
import { findHighlights } from '../logic/keywords'
import { AnswerChips, BadChips, KeyRules, Marked } from './ChoiceCard'

/** "PDF 정답과 다름" 노란 안내 상자 */
export function MismatchBox({ q }: { q: Question }) {
  if (!q.mismatch) return null
  return (
    <div className="rounded-2xl bg-warn-soft p-4 text-warn-ink" role="note">
      <p className="font-bold">⚠ PDF 정답과 달라요</p>
      <p className="mt-1">
        PDF 정답 <b>{q.mismatch.pdfAnswer.map(circ).join(', ')}</b> → 이 앱 정답 <b>{circ(q.answer[0])}</b> (채점은 이 앱 정답 기준)
      </p>
      <p className="mt-1 text-ink-2">{q.mismatch.reason}</p>
    </div>
  )
}

export function QuestionTags({ q }: { q: Question }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      <Badge>{sourceLabel(q)}</Badge>
      <SeenBadge n={q.seenIn.length} />
      {q.outOfScope && <OutBadge reason={q.outReason} />}
      {q.oldSubject && q.oldSubjectNo !== q.subject && <Badge>원래 {q.oldSubjectNo}과목 {q.oldSubject}</Badge>}
      {!q.outOfScope && <Badge tone="primary">{subjectLabel(q.subject)}</Badge>}
      <Badge tone="primary">{topicByKey(q.topic)?.name ?? q.topic}</Badge>
      {q.themes.map((t) => (
        <Badge key={t}>{THEME_INFO[t].name}</Badge>
      ))}
      {q.mismatch && <Badge tone="warn">PDF 정답과 다름</Badge>}
      {q.ambiguous && <Badge tone="warn">애매함</Badge>}
      {q.flags.uncertain && <Badge tone="warn">분류 확인 중</Badge>}
    </div>
  )
}

/** 계산 문제 단계별 풀이 */
export function StepsView({ steps }: { steps: string[] }) {
  return (
    <section className="rounded-2xl bg-surface-2 p-4" aria-label="단계별 풀이" data-steps>
      <p className="font-bold">🧮 단계별 풀이</p>
      <ol className="mt-1.5 list-decimal space-y-1 pl-5 leading-relaxed">
        {steps.map((s, i) => (
          <li key={i} className="whitespace-pre-line">
            <Marked text={s} />
          </li>
        ))}
      </ol>
    </section>
  )
}

/** 코드 문제 변수표 */
export function VarsView({ vars }: { vars: NonNullable<Question['explanation']['vars']> }) {
  return (
    <section className="rounded-2xl bg-surface-2 p-4" aria-label="변수표" data-vars>
      <p className="font-bold">📋 {vars.title ?? '변수표 (줄마다 값 변화)'}</p>
      <div className="mt-2 overflow-x-auto">
        <table className="w-full border-collapse font-mono text-sm">
          <thead>
            <tr>
              {vars.cols.map((c) => (
                <th key={c} className="border-b-2 border-line px-2 py-1 text-left font-bold">
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {vars.rows.map((r, i) => (
              <tr key={i} className="border-b border-line/60">
                {r.map((cell, j) => (
                  <td key={j} className="px-2 py-1 whitespace-pre">
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}

/**
 * 해설. picked를 주면 내가 고른 오답의 이유를 맨 위에 강조한다.
 * 순서: (PDF 정답과 다름) → 내가 고른 오답이 틀린 이유 → 정답 이유 → 단계별 풀이·변수표 → 나머지 오답 이유 → 참고 → 같은 문제가 나온 회차
 */
export function ExplanationView({
  q,
  picked,
  showTags = true,
  reasonsInline = false,
}: {
  q: Question
  picked?: string[]
  showTags?: boolean
  /** 오답 이유·정답 이유를 보기 카드 아래에 이미 붙였으면 true: 여기서는 풀이·참고만 */
  reasonsInline?: boolean
}) {
  const g = picked ? grade(q.answer, picked) : null
  const myWrong = g ? g.wrongPicks : []
  const restWrong = q.choices.filter((c) => !q.answer.includes(c.label) && !myWrong.includes(c.label))
  const choiceText = (l: string) => q.choices.find((c) => c.label === l)?.text ?? ''
  const hl = findHighlights(q)
  const badKeys = (l: string) => (q.answer.includes(l) ? [] : (hl.choices[l]?.keys ?? []))
  const lineMarks = [...hl.stem, ...hl.answerKeys]

  return (
    <div className="prose-q space-y-4">
      <MismatchBox q={q} />
      {q.ambiguous && (
        <div className="rounded-2xl bg-warn-soft p-4 text-sm text-warn-ink" role="note">
          <b>애매함</b> · {q.ambiguous}
        </div>
      )}

      {!reasonsInline && myWrong.length > 0 && (
        <section className="rounded-2xl bg-bad-soft p-4" aria-label="내가 고른 보기가 틀린 이유">
          {myWrong.map((l) => (
            <div key={l}>
              <p className="font-bold text-bad-ink">✕ 내가 고른 {circ(l)}이 틀린 이유</p>
              {choiceText(l) && (
                <p className="mt-0.5 line-clamp-2 text-sm text-ink-2">
                  <Marked text={choiceText(l)} bad={badKeys(l)} />
                </p>
              )}
              <p className="mt-1">
                <BadChips keys={badKeys(l)} text={q.explanation.wrong[l]} />→ <Marked text={q.explanation.wrong[l]} marks={hl.stem} bad={badKeys(l)} />
              </p>
            </div>
          ))}
        </section>
      )}

      {!reasonsInline && (
        <section aria-label="정답 이유">
          <p className="font-bold text-ok-ink">✓ 정답 {circ(q.answer[0])}</p>
          <AnswerChips answers={q.answer.map((l) => ({ label: l, keys: hl.choices[l]?.keys ?? [] }))} text={q.explanation.correct.join('\n')} />
          <ul className="mt-1.5 space-y-1">
            {q.explanation.correct.map((line, i) => (
              <li key={i} className="leading-relaxed">
                <Marked text={line} marks={lineMarks} />
              </li>
            ))}
          </ul>
          {hl.line && <KeyRules line={hl.line} className="mt-2 bg-surface-2" />}
        </section>
      )}

      {q.explanation.steps && <StepsView steps={q.explanation.steps} />}
      {q.explanation.vars && <VarsView vars={q.explanation.vars} />}

      {!reasonsInline && restWrong.length > 0 && (
        <section aria-label="오답 이유">
          <p className="font-bold text-ink-2">{myWrong.length > 0 ? '나머지 오답' : '오답 이유'}</p>
          <ul className="mt-1.5 space-y-2">
            {restWrong.map((c) => (
              <li key={c.label} className="leading-relaxed">
                <span className="font-semibold text-bad-ink">✕ {circ(c.label)}</span>{' '}
                <span className="text-ink-2">
                  <BadChips keys={badKeys(c.label)} text={q.explanation.wrong[c.label]} />→ <Marked text={q.explanation.wrong[c.label]} marks={hl.stem} bad={badKeys(c.label)} />
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {q.explanation.notes.length > 0 && (
        <section className="rounded-2xl bg-surface-2 p-4 text-sm" aria-label="참고">
          {q.explanation.notes.map((n, i) => (
            <p key={i} className={cx(i > 0 && 'mt-1')}>
              <b>참고</b> <Marked text={n} />
            </p>
          ))}
        </section>
      )}

      {q.seenIn.length > 1 && (
        <p className="rounded-2xl bg-primary-soft p-4 text-sm text-primary">
          <b>{q.seenIn.length}회 출제</b> · {q.seenIn.map((e) => examTitle(e)).join(' · ')}
        </p>
      )}

      {q.outOfScope && (
        <p className="rounded-2xl bg-warn-soft p-4 text-sm text-warn-ink">
          <b>2027 출제기준 범위 밖</b> · {q.outReason ?? topicByKey(q.topic)?.desc}
        </p>
      )}

      {q.pdfExplanation.length > 0 && (
        <details className="rounded-2xl bg-surface-2 p-4 text-sm">
          <summary className="cursor-pointer font-semibold text-ink-2">원본 해설 보기</summary>
          <div className="mt-2 space-y-1.5 text-ink-2">
            {q.pdfExplanation.map((p, i) => (
              <p key={i}>{p}</p>
            ))}
          </div>
        </details>
      )}

      {showTags && <QuestionTags q={q} />}
    </div>
  )
}
