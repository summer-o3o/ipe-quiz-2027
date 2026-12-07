import { AnimatePresence, motion } from 'motion/react'
import { useMemo } from 'react'
import { useReducedMotion } from '../lib/hooks'
import { BoltIcon, FlameIcon, GoalRing } from './ui'

/** 연속 정답 수 (콤보). 3·5·10에서 배지가 통통 튄다. */
export function ComboBadge({ combo, burst }: { combo: number; burst: boolean }) {
  if (combo < 2) return <span className="w-14" aria-hidden />
  return (
    <motion.span
      key={burst ? `b${combo}` : 'c'}
      initial={burst ? { scale: 0.6 } : false}
      animate={{ scale: 1 }}
      transition={{ type: 'spring', stiffness: 520, damping: 16 }}
      className="inline-flex items-center gap-1 rounded-full bg-flame/15 px-2.5 py-1 text-sm font-extrabold text-flame"
      aria-label={`${combo}콤보`}
    >
      <FlameIcon className="size-4" />
      {combo}
      {burst && <span className="text-xs">콤보!</span>}
    </motion.span>
  )
}

/** 작은 색종이 효과 (동작 줄이기면 표시하지 않음) */
export function Confetti({ fire, count = 28 }: { fire: number; count?: number }) {
  const reduced = useReducedMotion()
  const pieces = useMemo(() => {
    // fire 값을 씨앗으로 쓰는 의사 난수 (렌더 중 Math.random 대신)
    let seed = (fire % 2147483647) || 1
    const rnd = () => {
      seed = (seed * 16807) % 2147483647
      return seed / 2147483647
    }
    return Array.from({ length: count }, (_, i) => ({
      id: `${fire}-${i}`,
      x: (rnd() - 0.5) * 340,
      y: -(120 + rnd() * 200),
      r: rnd() * 540 - 270,
      c: ['var(--c-primary)', 'var(--c-ok)', 'var(--c-warn)', 'var(--c-flame)', 'var(--c-bad)'][i % 5],
      s: 6 + rnd() * 6,
    }))
  }, [fire, count])
  if (!fire || reduced) return null
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-1/3 z-[60] flex justify-center" aria-hidden>
      {pieces.map((p) => (
        <motion.span
          key={p.id}
          className="absolute rounded-sm"
          style={{ width: p.s, height: p.s * 0.6, background: p.c }}
          initial={{ x: 0, y: 0, opacity: 1, rotate: 0 }}
          animate={{ x: p.x, y: [0, p.y, p.y + 260], opacity: [1, 1, 0], rotate: p.r }}
          transition={{ duration: 0.9, ease: 'easeOut' }}
        />
      ))}
    </div>
  )
}

/** "+10 XP"가 떠오른다 */
export function XPFloat({ amount, k }: { amount: number; k: number }) {
  return (
    <AnimatePresence>
      {amount > 0 && (
        <motion.div
          key={k}
          className="pointer-events-none fixed inset-x-0 top-[22%] z-[60] flex justify-center"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: [0, 1, 1, 0], y: [12, -10, -18, -30] }}
          transition={{ duration: 0.9, times: [0, 0.3, 0.7, 1] }}
          aria-live="polite"
        >
          <span className="inline-flex items-center gap-1 rounded-full bg-primary px-4 py-1.5 text-lg font-extrabold text-on-primary shadow-lg">
            <BoltIcon className="size-5" />+{amount} XP
          </span>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

/** 졸업·하루 목표 달성 축하 화면 */
export function Celebration({
  open,
  kind,
  title,
  sub,
  goal,
  onClose,
}: {
  open: boolean
  kind: 'goal' | 'graduate'
  title: string
  sub?: string
  goal?: { value: number; goal: number }
  onClose: () => void
}) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-[55] grid place-items-center bg-black/45 p-gutter"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          onClick={onClose}
          role="dialog"
          aria-modal="true"
          aria-label={title}
        >
          <motion.div
            initial={{ scale: 0.9, y: 20 }}
            animate={{ scale: 1, y: 0 }}
            transition={{ type: 'spring', stiffness: 420, damping: 26 }}
            className="w-full max-w-sm rounded-card bg-bg p-card text-center shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto grid place-items-center">
              {kind === 'goal' && goal ? (
                <GoalRing value={goal.value} goal={goal.goal} size="8.5rem">
                  <span className="text-3xl font-extrabold text-ok">✓</span>
                </GoalRing>
              ) : (
                <div className="grid size-28 place-items-center rounded-full bg-primary-soft text-5xl" aria-hidden>
                  <svg viewBox="0 0 64 64" className="size-16 text-primary">
                    <path fill="currentColor" d="M32 8 4 22l28 14 22-11v15h4V22L32 8z" />
                    <path fill="currentColor" opacity=".6" d="M14 32v10c0 5 8 10 18 10s18-5 18-10V32L32 41 14 32z" />
                  </svg>
                </div>
              )}
            </div>
            <p className="mt-4 text-2xl font-extrabold">{title}</p>
            {sub && <p className="mt-1 text-ink-2">{sub}</p>}
            <button type="button" onClick={onClose} className="mt-5 min-h-tap w-full rounded-2xl bg-primary text-lg font-semibold text-on-primary">
              계속
            </button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
