import { useEffect, useState } from 'react'
import { useProgress } from '../store/progress'

/** 문제마다 내 메모 한 줄 (입력을 멈추면 저장) */
export function MemoField({ qid }: { qid: string }) {
  const saved = useProgress((s) => s.memos[qid] ?? '')
  const setMemo = useProgress((s) => s.setMemo)
  const [text, setText] = useState(saved)
  const [prevQid, setPrevQid] = useState(qid)
  if (prevQid !== qid) {
    setPrevQid(qid)
    setText(saved)
  }
  useEffect(() => {
    if (text === saved) return
    const t = setTimeout(() => setMemo(qid, text), 400)
    return () => clearTimeout(t)
  }, [text, saved, qid, setMemo])
  return (
    <label className="block">
      <span className="text-sm font-semibold text-ink-2">내 메모</span>
      <input
        value={text}
        onChange={(e) => setText(e.target.value)}
        onBlur={() => text !== saved && setMemo(qid, text)}
        maxLength={200}
        placeholder="헷갈린 점을 한 줄로 적어 두세요"
        className="mt-1 min-h-12 w-full rounded-2xl bg-surface-2 px-4 text-base outline-none placeholder:text-muted focus:ring-2 focus:ring-primary"
      />
    </label>
  )
}
