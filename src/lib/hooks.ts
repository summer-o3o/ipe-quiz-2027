import { useEffect, useState } from 'react'

export function useMediaQuery(query: string): boolean {
  const [match, setMatch] = useState(() => typeof window !== 'undefined' && window.matchMedia(query).matches)
  useEffect(() => {
    const mq = window.matchMedia(query)
    const on = () => setMatch(mq.matches)
    on()
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [query])
  return match
}

/** 2단 화면인지 (문제 옆에 해설·번호표를 같이 보여 줄 만큼 넓은지). .auto-cols 의 최소 폭 34rem × 2 + 여백 */
export function useWide(): boolean {
  return useMediaQuery('(min-width: 72rem)')
}

/** 화면을 처음 그릴 때의 시각 (렌더 중에 Date를 직접 부르지 않으려고) */
export function useNow(): number {
  const [now] = useState(() => Date.now())
  return now
}

export function useReducedMotion(): boolean {
  return useMediaQuery('(prefers-reduced-motion: reduce)')
}

export function formatDuration(ms: number): string {
  const total = Math.max(0, Math.round(ms / 1000))
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  const p = (n: number) => String(n).padStart(2, '0')
  return h > 0 ? `${h}:${p(m)}:${p(s)}` : `${p(m)}:${p(s)}`
}

export function formatKoreanDuration(ms: number): string {
  const min = Math.round(ms / 60000)
  if (min < 1) return `${Math.max(1, Math.round(ms / 1000))}초`
  const h = Math.floor(min / 60)
  return h > 0 ? `${h}시간 ${min % 60}분` : `${min}분`
}

export function formatDate(iso?: string): string {
  if (!iso) return '-'
  const d = new Date(iso)
  return `${d.getMonth() + 1}월 ${d.getDate()}일`
}

export function formatDateTime(iso?: string): string {
  if (!iso) return '없음'
  const d = new Date(iso)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}.${p(d.getMonth() + 1)}.${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`
}
