import { motion } from 'motion/react'
import type { Question } from '../data/schema'
import { cx } from '../lib/cx'
import { CheckIcon, XIcon } from './ui'
import { circ } from '../data/topics'

/**
 * 확인 뒤 화면 아래에 붙는 결과 바.
 * 해설은 여기 넣지 않는다: 오답 이유는 그 보기 카드 아래, 정답 이유는 정답 보기 카드 아래, 참고·공식 문서는 보기들 밑에 나온다.
 * 바에는 맞음/틀림 한 줄 + 오답노트 안내 + 계속 버튼만 둔다.
 */
export function ResultSheet({
  q,
  correct,
  phrase,
  noteMsg,
  onAddNote,
  inNote,
  onContinue,
  continueLabel = '계속',
}: {
  q: Question
  correct: boolean
  phrase: string
  noteMsg?: string
  onAddNote?: () => void
  inNote: boolean
  onContinue: () => void
  continueLabel?: string
}) {
  return (
    <motion.section
      role="region"
      aria-label={correct ? '정답 결과' : '오답 결과'}
      aria-live="polite"
      initial={{ y: '100%' }}
      animate={{ y: 0 }}
      transition={{ duration: 0.25, ease: [0.2, 0.9, 0.3, 1] }}
      className={cx('fixed inset-x-0 bottom-0 z-40 rounded-t-[1.5rem] shadow-[0_-10px_30px_rgba(0,0,0,0.15)] pb-safe', correct ? 'bg-ok-soft' : 'bg-bad-soft')}
    >
      <div className="mx-auto w-full max-w-[min(100%,90rem)] px-gutter pt-3">
        <div className="flex items-center gap-3">
          <span className={cx('grid size-10 shrink-0 place-items-center rounded-full text-white', correct ? 'bg-ok' : 'bg-bad')} aria-hidden>
            {correct ? <CheckIcon className="size-6" draw /> : <XIcon className="size-6" />}
          </span>
          <div className="min-w-0 flex-1">
            <p className={cx('truncate text-lg font-extrabold', correct ? 'text-ok-ink' : 'text-bad-ink')}>
              <span className="sr-only">{correct ? '정답. ' : '오답. '}</span>
              {phrase}
            </p>
            <p className={cx('text-sm font-semibold', correct ? 'text-ok-ink' : 'text-bad-ink')}>
              {!correct && `정답은 ${circ(q.answer[0])}번이에요 · `}해설은 보기 바로 아래에 있어요
            </p>
          </div>
          {noteMsg ? (
            <p className={cx('hidden shrink-0 text-sm font-semibold min-[26rem]:block', correct ? 'text-ok-ink' : 'text-bad-ink')}>📒 {noteMsg}</p>
          ) : onAddNote && !inNote ? (
            <button type="button" onClick={onAddNote} className="min-h-11 shrink-0 rounded-xl bg-bg/70 px-3 text-sm font-semibold text-ink-2">
              + 오답노트
            </button>
          ) : null}
        </div>
        <button
          type="button"
          onClick={onContinue}
          className={cx('mt-3 min-h-tap w-full rounded-2xl text-lg font-bold text-white active:scale-[0.99]', correct ? 'bg-ok' : 'bg-bad')}
        >
          {continueLabel}
        </button>
      </div>
    </motion.section>
  )
}
