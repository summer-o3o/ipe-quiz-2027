import { useRef, useState } from 'react'
import { useBank } from '../data/bank'
import { feedback } from '../lib/feedback'
import { formatDateTime, useNow } from '../lib/hooks'
import { backupFileName, makeBackup, parseBackup } from '../store/backup'
import { pickData, STORAGE_VERSION, useProgress, type Theme } from '../store/progress'
import { Button, Card, Modal, Page, PageHeader } from './ui'
import { cx } from '../lib/cx'

function Row({ label, desc, children }: { label: string; desc?: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line py-3 first:border-t-0">
      {/* 글자 칸에 최소 너비: 자리가 모자라면 오른쪽 조작 버튼이 다음 줄로 내려간다 (글자가 세로로 찌그러지지 않게) */}
      <div className="min-w-0 flex-1 basis-[12rem]">
        <p className="font-semibold">{label}</p>
        {desc && <p className="text-sm text-muted">{desc}</p>}
      </div>
      {children}
    </div>
  )
}

function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={() => onChange(!on)}
      className={cx('relative h-8 w-14 shrink-0 rounded-full transition-colors', on ? 'bg-primary' : 'bg-surface-2')}
    >
      <span className={cx('absolute top-1 size-6 rounded-full bg-white shadow transition-[left]', on ? 'left-7' : 'left-1')} />
      <span className="sr-only">{on ? '켜짐' : '꺼짐'}</span>
    </button>
  )
}

function Stepper({ value, onChange, min, max, step, unit }: { value: number; onChange: (v: number) => void; min: number; max: number; step: number; unit: string }) {
  return (
    <div className="flex items-center gap-1">
      <button type="button" className="grid size-11 place-items-center rounded-xl bg-surface-2 text-lg font-bold" onClick={() => onChange(Math.max(min, value - step))} aria-label="줄이기">
        −
      </button>
      <span className="min-w-[4.5rem] text-center font-bold tabular-nums">
        {value}
        {unit}
      </span>
      <button type="button" className="grid size-11 place-items-center rounded-xl bg-surface-2 text-lg font-bold" onClick={() => onChange(Math.min(max, value + step))} aria-label="늘리기">
        +
      </button>
    </div>
  )
}

export function SettingsScreen() {
  const settings = useProgress((s) => s.settings)
  const set = useProgress((s) => s.setSettings)
  const lastBackupAt = useProgress((s) => s.lastBackupAt)
  const markBackup = useProgress((s) => s.markBackup)
  const replaceAll = useProgress((s) => s.replaceAll)
  const resetAll = useProgress((s) => s.resetAll)
  const bank = useBank((s) => s.bank)
  const file = useRef<HTMLInputElement>(null)
  const [msg, setMsg] = useState<string>()
  const [confirmReset, setConfirmReset] = useState(false)
  const [pendingImport, setPendingImport] = useState<ReturnType<typeof parseBackup> | null>(null)

  const doExport = () => {
    const now = new Date()
    const text = makeBackup(pickData(useProgress.getState()), now)
    const blob = new Blob([text], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = backupFileName(now)
    document.body.appendChild(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(a.href), 2000)
    markBackup(now.toISOString())
    setMsg('기록 파일을 저장했어요.')
  }

  const onFile = async (f: File | undefined) => {
    if (!f) return
    try {
      setPendingImport(parseBackup(await f.text()))
    } catch (e) {
      setMsg(`가져오기 실패: ${(e as Error).message}`)
    } finally {
      if (file.current) file.current.value = ''
    }
  }

  const now = useNow()
  const backupAge = lastBackupAt ? Math.floor((now - new Date(lastBackupAt).getTime()) / 86400000) : null

  return (
    <>
      <PageHeader title="설정" />
      <Page>
        <div className="auto-cols">
          <div className="space-y-4">
            <Card className="bg-primary-soft">
              <p className="text-lg font-bold">기록 내보내기</p>
              <p className="mt-1 text-sm text-ink-2">
                기록은 이 브라우저(주소별)에만 저장돼요. 폰 ↔ 맥으로 옮기거나 백업하려면 파일로 내보내세요.
              </p>
              <p className={cx('mt-2 text-sm font-semibold', backupAge === null || backupAge >= 7 ? 'text-bad-ink' : 'text-ink-2')}>
                마지막 백업: {formatDateTime(lastBackupAt)}
                {backupAge !== null && backupAge >= 7 ? ` (${backupAge}일 전)` : ''}
              </p>
              <Button big className="mt-3" onClick={doExport}>
                기록 내보내기 (JSON)
              </Button>
              <Button tone="soft" className="mt-2 w-full" onClick={() => file.current?.click()}>
                기록 가져오기
              </Button>
              <input ref={file} type="file" accept="application/json,.json" className="hidden" onChange={(e) => onFile(e.target.files?.[0])} />
              {msg && (
                <p className="mt-2 text-sm font-semibold" role="status">
                  {msg}
                </p>
              )}
            </Card>

            <Card>
              <p className="mb-1 font-bold">공부</p>
              <Row label="시험일" desc="넣으면 홈에 D-day가 보여요. 비워 둘 수 있어요">
                <div className="flex items-center gap-2">
                  <input
                    type="date"
                    value={settings.examDate ?? ''}
                    onChange={(e) => set({ examDate: e.target.value || undefined })}
                    className="min-h-11 rounded-xl bg-surface-2 px-3 font-semibold"
                    aria-label="시험일"
                  />
                  {settings.examDate && (
                    <Button tone="soft" onClick={() => set({ examDate: undefined })}>
                      비우기
                    </Button>
                  )}
                </div>
              </Row>
              <Row label="하루 N문항" desc="하루 목표이자 '하루 N문항' 문제 수 · 채우면 +50 XP">
                <Stepper value={settings.dailyGoal} onChange={(v) => set({ dailyGoal: v })} min={5} max={100} step={5} unit="문제" />
              </Row>
              <Row label="2027 범위 밖 문제도 보기" desc="옛 과목(전자계산기구조 등)·출제기준에서 빠진 문제. 연도별 풀기에서는 늘 보여요">
                <Toggle on={settings.showOutOfScope} onChange={(v) => set({ showOutOfScope: v })} label="범위 밖 문제 보기" />
              </Row>
              <Row label="실전 모의고사" desc="80문항 · 120분 (실제 필기 시험 시간)">
                <span className="font-bold">{settings.examMinutes}분</span>
              </Row>
            </Card>
          </div>

          <div className="space-y-4">
            <Card>
              <p className="mb-1 font-bold">화면과 소리</p>
              <Row label="화면 모드">
                <div className="flex gap-1 rounded-2xl bg-surface-2 p-1" role="radiogroup" aria-label="화면 모드">
                  {(
                    [
                      ['system', '기기 설정'],
                      ['light', '라이트'],
                      ['dark', '다크'],
                    ] as Array<[Theme, string]>
                  ).map(([k, l]) => (
                    <button key={k} type="button" role="radio" aria-checked={settings.theme === k} onClick={() => set({ theme: k })} className={cx('min-h-10 rounded-xl px-3 text-sm font-semibold', settings.theme === k ? 'bg-bg shadow' : 'text-muted')}>
                      {l}
                    </button>
                  ))}
                </div>
              </Row>
              <Row label="효과음" desc="직접 만든 짧은 소리 (실전 모의고사에서는 꺼짐)">
                <Toggle
                  on={settings.sound}
                  onChange={(v) => {
                    set({ sound: v })
                    if (v) feedback('correct', { sound: true, vibration: false })
                  }}
                  label="효과음"
                />
              </Row>
              <Row label="진동" desc="안드로이드는 진동, 아이폰(iOS 18 이상)은 짧은 햅틱">
                <Toggle
                  on={settings.vibration}
                  onChange={(v) => {
                    set({ vibration: v })
                    if (v) feedback('correct', { sound: false, vibration: true })
                  }}
                  label="진동"
                />
              </Row>
            </Card>

            <Card className="text-sm text-ink-2">
              <p className="mb-1 font-bold text-ink">정보</p>
              <p>지금 주소: <span className="break-all font-mono">{window.location.origin}</span></p>
              <p className="mt-1">기록은 주소마다 따로 저장돼요. 폰에서는 늘 같은 https://….ts.net 주소로 여세요.</p>
              <p className="mt-2">
                문제 데이터 {bank?.version ?? '-'} · {bank?.questions.length ?? 0}문제 · 저장 형식 v{STORAGE_VERSION}
              </p>
              <Button tone="ghost" className="mt-3 !px-0 text-bad-ink" onClick={() => setConfirmReset(true)}>
                모든 기록 지우기
              </Button>
            </Card>
          </div>
        </div>
      </Page>

      <Modal
        open={!!pendingImport}
        onClose={() => setPendingImport(null)}
        title="기록을 가져올까요?"
        actions={
          <>
            <Button tone="soft" className="flex-1" onClick={() => setPendingImport(null)}>
              취소
            </Button>
            <Button
              className="flex-1"
              onClick={() => {
                if (pendingImport) replaceAll(pendingImport)
                setPendingImport(null)
                setMsg('기록을 가져왔어요.')
              }}
            >
              가져오기
            </Button>
          </>
        }
      >
        지금 기록을 파일의 기록으로 바꿔요. (푼 문제 {Object.keys(pendingImport?.stats ?? {}).length}개 · 누적 XP {pendingImport?.xpTotal ?? 0})
      </Modal>
      <Modal
        open={confirmReset}
        onClose={() => setConfirmReset(false)}
        title="모든 기록을 지울까요?"
        actions={
          <>
            <Button tone="soft" className="flex-1" onClick={() => setConfirmReset(false)}>
              취소
            </Button>
            <Button
              tone="bad"
              className="flex-1"
              onClick={() => {
                resetAll()
                setConfirmReset(false)
                setMsg('기록을 지웠어요.')
              }}
            >
              지우기
            </Button>
          </>
        }
      >
        되돌릴 수 없어요. 먼저 기록을 내보내 두는 걸 추천해요.
      </Modal>
    </>
  )
}
