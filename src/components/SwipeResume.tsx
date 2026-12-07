import { animate, motion, useMotionValue } from 'motion/react'
import { useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { Button, Modal } from './ui'
import { cx } from '../lib/cx'

/** 왼쪽으로 밀었을 때 드러나는 휴지통 칸 너비(px) */
const REVEAL = 88

function TrashIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      <path d="M3 6h18M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2m2 0-1 14a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2L6 6M10 11v6M14 11v6" />
    </svg>
  )
}

/**
 * 이어 풀기 카드. 누르면 이어서 풀고, 오른쪽에서 왼쪽으로 밀면 휴지통이 나온다.
 * 휴지통을 누르면 "이어서 풀 수 없어요" 확인 모달을 띄우고, 지우기를 누르면 onDelete.
 */
export function SwipeResume({ to, name, onDelete, className, children }: { to: string; name: string; onDelete: () => void; className?: string; children: ReactNode }) {
  const x = useMotionValue(0)
  const [open, setOpen] = useState(false)
  const [ask, setAsk] = useState(false)
  const dragged = useRef(false)

  const snap = (next: boolean) => {
    setOpen(next)
    void animate(x, next ? -REVEAL : 0, { type: 'spring', stiffness: 500, damping: 40 })
  }

  return (
    <>
      <div className="relative overflow-hidden rounded-card">
        <button
          type="button"
          onClick={() => setAsk(true)}
          tabIndex={open ? 0 : -1}
          aria-hidden={!open}
          aria-label={`${name} 이어 풀기 지우기`}
          className="absolute inset-y-0 right-0 flex flex-col items-center justify-center gap-1 bg-bad text-sm font-bold text-white"
          style={{ width: REVEAL }}
        >
          <TrashIcon className="size-6" />
          지우기
        </button>
        <motion.div
          drag="x"
          dragDirectionLock
          dragConstraints={{ left: -REVEAL, right: 0 }}
          dragElastic={{ left: 0.15, right: 0 }}
          dragMomentum={false}
          style={{ x, touchAction: 'pan-y' }}
          onPointerDown={() => {
            dragged.current = false
          }}
          onDragStart={() => {
            dragged.current = true
          }}
          onDragEnd={(_, info) => {
            if (open) snap(info.offset.x < 30)
            else snap(info.offset.x < -REVEAL / 2 || info.velocity.x < -400)
          }}
          className="relative"
        >
          <Link
            to={to}
            draggable={false}
            onClickCapture={(e) => {
              // 밀고 있던 중이거나 휴지통이 열려 있으면 이동하지 않는다 (열려 있으면 닫기)
              if (dragged.current || open) {
                e.preventDefault()
                if (!dragged.current) snap(false)
              }
            }}
            className={cx('flex select-none items-center gap-3 p-card', className)}
          >
            {children}
          </Link>
        </motion.div>
      </div>
      <Modal
        open={ask}
        onClose={() => setAsk(false)}
        title="이어 풀기를 지울까요?"
        actions={
          <>
            <Button tone="soft" className="flex-1" onClick={() => setAsk(false)}>
              취소
            </Button>
            <Button
              tone="bad"
              className="flex-1"
              onClick={() => {
                setAsk(false)
                snap(false)
                onDelete()
              }}
            >
              지우기
            </Button>
          </>
        }
      >
        <b>{name}</b>
        <br />
        지우면 이어서 풀 수 없어요. 지금까지 고른 답과 남은 시간이 사라져요.
      </Modal>
    </>
  )
}
