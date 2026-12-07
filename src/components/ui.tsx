import { motion } from 'motion/react'
import { useEffect, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router'
import { cx } from '../lib/cx'


/** 테두리 없는 둥근 카드 */
export function Card({ children, className, as = 'div' }: { children: ReactNode; className?: string; as?: 'div' | 'section' }) {
  const C = as
  return <C className={cx('rounded-card bg-surface p-card', className)}>{children}</C>
}

type BtnTone = 'primary' | 'ok' | 'bad' | 'soft' | 'ghost'
const TONES: Record<BtnTone, string> = {
  primary: 'bg-primary text-on-primary disabled:bg-surface-2 disabled:text-muted',
  ok: 'bg-ok text-white',
  bad: 'bg-bad text-white',
  soft: 'bg-surface-2 text-ink',
  ghost: 'bg-transparent text-ink-2',
}

export function Button({
  children,
  tone = 'primary',
  big,
  className,
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { tone?: BtnTone; big?: boolean }) {
  return (
    <button
      type="button"
      {...rest}
      className={cx(
        'inline-flex items-center justify-center gap-2 rounded-2xl font-semibold transition-[transform,background-color] active:scale-[0.98] disabled:cursor-not-allowed disabled:active:scale-100',
        big ? 'min-h-tap w-full px-6 text-lg' : 'min-h-11 px-4 text-sm',
        TONES[tone],
        className,
      )}
    >
      {children}
    </button>
  )
}

/** 화면 아래에 고정된 큰 버튼 영역. 화면 폭에 맞게 늘어나고 아이폰 홈 막대 영역을 피한다. */
export function BottomBar({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cx('fixed inset-x-0 bottom-0 z-30 border-t border-line bg-bg/95 backdrop-blur pb-safe', className)}>
      <div className="mx-auto flex w-full max-w-[min(100%,90rem)] gap-3 px-gutter pt-3">{children}</div>
    </div>
  )
}

export function Badge({ children, tone = 'soft', className }: { children: ReactNode; tone?: 'soft' | 'ok' | 'bad' | 'warn' | 'primary'; className?: string }) {
  const t = {
    soft: 'bg-surface-2 text-ink-2',
    ok: 'bg-ok-soft text-ok-ink',
    bad: 'bg-bad-soft text-bad-ink',
    warn: 'bg-warn-soft text-warn-ink',
    primary: 'bg-primary-soft text-primary',
  }[tone]
  return <span className={cx('inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold', t, className)}>{children}</span>
}

/** 2027 출제기준 범위 밖 문제 표시 */
export function OutBadge({ reason, className }: { reason?: string; className?: string }) {
  return (
    <span className={cx('inline-flex items-center rounded-full bg-warn-soft px-2 py-0.5 text-[0.7rem] leading-none font-extrabold text-warn-ink', className)} title={reason ? `2027 범위 밖 · ${reason}` : '2027 범위 밖'}>
      범위 밖
    </span>
  )
}

/** 여러 회차에 나온 문제: "N회 출제" */
export function SeenBadge({ n, className }: { n: number; className?: string }) {
  if (n < 2) return null
  return (
    <span className={cx('inline-flex items-center rounded-full bg-primary px-2 py-0.5 text-[0.7rem] leading-none font-extrabold text-on-primary', className)} title={`${n}개 회차에 나온 문제`}>
      {n}회 출제
    </span>
  )
}

/** 고르기 버튼 묶음 (라디오) */
export function Segmented<T extends string>({ value, onChange, items, label, className }: { value: T; onChange: (v: T) => void; items: ReadonlyArray<readonly [T, string]>; label: string; className?: string }) {
  return (
    <div role="radiogroup" aria-label={label} className={cx('inline-flex flex-wrap rounded-full bg-surface p-1 text-sm', className)}>
      {items.map(([k, l]) => (
        <button key={k} type="button" role="radio" aria-checked={value === k} onClick={() => onChange(k)} className={cx('inline-flex min-h-9 items-center rounded-full px-3.5 font-bold transition', value === k ? 'bg-ink text-bg' : 'text-ink-2')}>
          {l}
        </button>
      ))}
    </div>
  )
}

/** ✓ 아이콘. draw=true면 선이 그려지는 움직임 (0.3초) */
export function CheckIcon({ className, draw }: { className?: string; draw?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <motion.path
        d="M5 12.5l4.5 4.5L19 7.5"
        initial={draw ? { pathLength: 0 } : false}
        animate={{ pathLength: 1 }}
        transition={{ duration: 0.3, ease: 'easeOut' }}
      />
    </svg>
  )
}

export function XIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" aria-hidden>
      <path d="M6.5 6.5l11 11M17.5 6.5l-11 11" />
    </svg>
  )
}

export function FlagIcon({ className, filled }: { className?: string; filled?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill={filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth={2} strokeLinejoin="round" aria-hidden>
      <path d="M5 21V4M5 4h11l-2 4 2 4H5" />
    </svg>
  )
}

export function FlameIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden>
      <path fill="currentColor" d="M12 2c1 3.2 4.6 5.4 4.6 10.1A4.6 4.6 0 0 1 12 17a4.6 4.6 0 0 1-4.6-4.9c0-1.8.8-3.2 1.9-4.3.2 1.6.9 2.6 2 3.2C10.6 8 11.1 4.6 12 2z" />
      <path fill="currentColor" opacity=".55" d="M12 22a6 6 0 0 1-6-6c0-1 .2-1.9.6-2.7.6 3 2.8 5.1 5.4 5.1s4.8-2.1 5.4-5.1c.4.8.6 1.7.6 2.7a6 6 0 0 1-6 6z" />
    </svg>
  )
}

export function BoltIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden>
      <path fill="currentColor" d="M13.5 2L4 13.5h6.5L9.5 22 20 9.5h-6.6L13.5 2z" />
    </svg>
  )
}

export function ChevronLeft({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M15 5l-7 7 7 7" />
    </svg>
  )
}

export function ChevronRight({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M9 5l7 7-7 7" />
    </svg>
  )
}

/** 맨 위 진행 막대 */
export function ProgressBar({ value, max, tone = 'primary' }: { value: number; max: number; tone?: 'primary' | 'ok' }) {
  const pct = max > 0 ? Math.min(100, (value / max) * 100) : 0
  return (
    <div className="h-3 w-full overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-valuemin={0} aria-valuemax={max} aria-valuenow={value} aria-label="진행">
      <motion.div
        className={cx('h-full rounded-full', tone === 'ok' ? 'bg-ok' : 'bg-primary')}
        initial={false}
        animate={{ width: `${pct}%` }}
        transition={{ duration: 0.3, ease: 'easeOut' }}
      />
    </div>
  )
}

/** 하루 목표 링 */
export function GoalRing({ value, goal, size = '7rem', children }: { value: number; goal: number; size?: string; children?: ReactNode }) {
  const pct = goal > 0 ? Math.min(1, value / goal) : 0
  const r = 42
  const c = 2 * Math.PI * r
  return (
    <div className="relative grid shrink-0 place-items-center" style={{ width: size, height: size }}>
      <svg viewBox="0 0 100 100" className="absolute inset-0 h-full w-full -rotate-90" aria-hidden>
        <circle cx="50" cy="50" r={r} fill="none" strokeWidth="11" className="stroke-surface-2" />
        <motion.circle
          cx="50"
          cy="50"
          r={r}
          fill="none"
          strokeWidth="11"
          strokeLinecap="round"
          className={pct >= 1 ? 'stroke-ok' : 'stroke-primary'}
          strokeDasharray={c}
          initial={{ strokeDashoffset: c }}
          animate={{ strokeDashoffset: c * (1 - pct) }}
          transition={{ duration: 0.4, ease: 'easeOut' }}
        />
      </svg>
      <div className="relative text-center leading-tight">{children}</div>
    </div>
  )
}

/** 위쪽 머리글 (뒤로 가기 + 제목) */
export function PageHeader({ title, back = '/', right }: { title: string; back?: string | false; right?: ReactNode }) {
  const nav = useNavigate()
  return (
    <header className="sticky top-0 z-20 bg-bg/95 backdrop-blur pt-safe">
      <div className="mx-auto flex w-full max-w-[min(100%,90rem)] items-center gap-2 px-gutter py-3">
        {back !== false && (
          <button type="button" onClick={() => nav(back)} className="-ml-2 grid size-11 place-items-center rounded-full hover:bg-surface" aria-label="뒤로">
            <ChevronLeft className="size-6" />
          </button>
        )}
        <h1 className="min-w-0 flex-1 truncate text-lg font-bold">{title}</h1>
        {right}
      </div>
    </header>
  )
}

export function Page({ children, className }: { children: ReactNode; className?: string }) {
  return <main className={cx('mx-auto w-full max-w-[min(100%,90rem)] flex-1 px-gutter pb-32', className)}>{children}</main>
}

/** 가운데 뜨는 확인 창 (window.confirm 대신) */
export function Modal({ open, onClose, title, children, actions }: { open: boolean; onClose: () => void; title: string; children?: ReactNode; actions: ReactNode }) {
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])
  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-gutter" role="dialog" aria-modal="true" aria-label={title} onClick={onClose}>
      <motion.div
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.2 }}
        className="w-full max-w-md rounded-card bg-bg p-card shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="text-xl font-bold">{title}</h2>
        {children && <div className="mt-2 text-ink-2">{children}</div>}
        <div className="mt-5 flex gap-2">{actions}</div>
      </motion.div>
    </div>
  )
}

export function Empty({ title, desc, to, cta }: { title: string; desc?: string; to?: string; cta?: string }) {
  return (
    <Card className="mt-6 text-center">
      <p className="text-lg font-bold">{title}</p>
      {desc && <p className="mt-1 text-sm text-muted">{desc}</p>}
      {to && cta && (
        <Link to={to} className="mt-4 inline-flex min-h-11 items-center rounded-2xl bg-primary px-5 font-semibold text-on-primary">
          {cta}
        </Link>
      )}
    </Card>
  )
}
