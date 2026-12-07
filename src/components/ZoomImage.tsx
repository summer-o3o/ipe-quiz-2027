import { useEffect, useState } from 'react'
import { imgUrl } from '../data/bank'
import { cx } from '../lib/cx'

/** 그림을 누르면 전체 화면으로 크게 연다. 폰에서 두 손가락으로 더 확대하고 밀어서 볼 수 있다. */
export function ZoomImage({
  src,
  alt,
  w,
  h,
  className,
}: {
  src: string
  alt: string
  w?: number
  h?: number
  className?: string
}) {
  const [open, setOpen] = useState(false)
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={cx('group relative block w-full cursor-zoom-in text-left', className)}
        aria-label={`${alt} 크게 보기`}
      >
        <img src={imgUrl(src)} width={w} height={h} alt={alt} loading="lazy" className="w-full rounded-xl bg-white" />
        <span className="absolute right-2 bottom-2 rounded-full bg-black/70 px-2.5 py-1 text-xs font-bold text-white" aria-hidden>
          🔍 크게 보기
        </span>
      </button>
      {open && (
        <div role="dialog" aria-modal="true" aria-label={alt} className="fixed inset-0 z-50 flex flex-col bg-black/90">
          <div className="flex justify-end p-3">
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="min-h-tap rounded-full bg-white px-4 text-sm font-bold text-black"
            >
              닫기
            </button>
          </div>
          <div className="flex-1 overflow-auto p-3" onClick={() => setOpen(false)}>
            <img
              src={imgUrl(src)}
              alt={alt}
              className="mx-auto h-auto max-w-none bg-white"
              style={{ width: w ? `max(100%, ${w}px)` : undefined }}
              onClick={(e) => e.stopPropagation()}
            />
          </div>
        </div>
      )}
    </>
  )
}
