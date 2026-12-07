/**
 * 직접 만든 짧은 효과음(Web Audio 사인파·삼각파 조합)과 진동. 설정에서 켜야 동작한다 (기본 꺼짐).
 */
export type FeedbackKind = 'correct' | 'wrong' | 'combo' | 'graduate' | 'goal' | 'tap'

let ctx: AudioContext | null = null

function audio(): AudioContext | null {
  if (typeof window === 'undefined') return null
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!AC) return null
  if (!ctx || ctx.state === 'closed') ctx = new AC()
  return ctx
}

/** 지금 소리 장치를 버린다. 다음 소리 때 새로 만든다. */
function dropAudio() {
  const old = ctx
  ctx = null
  if (old && old.state !== 'closed') void old.close().catch(() => {})
}

// 화면을 벗어나면(다른 앱·잠금·다른 탭) 소리 장치를 닫는다.
// 아이폰 사파리는 돌아온 뒤 예전 장치가 "interrupted"나 소리 없는 "running"에 머무는 일이 있어서, 다음 탭에서 새로 만든다.
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') dropAudio()
  })
  window.addEventListener('pagehide', dropAudio)
}

/** 장치가 멈춰 있으면(suspended·interrupted) 깨운 뒤 소리를 낸다. 깨우지 못하면 새 장치로 한 번 더 */
function withAudio(play: (ac: AudioContext) => void) {
  const ac = audio()
  if (!ac) return
  if (ac.state === 'running') return play(ac)
  let done = false
  const fallback = setTimeout(() => {
    if (done) return
    done = true
    dropAudio()
    const fresh = audio()
    if (fresh) void fresh.resume().then(() => play(fresh), () => {})
  }, 250)
  ac.resume().then(
    () => {
      if (done) return
      done = true
      clearTimeout(fallback)
      play(ac)
    },
    () => {},
  )
}

/** 아이폰(사파리 18 이상)은 navigator.vibrate가 없어서, 숨긴 스위치를 눌러 기기 햅틱을 낸다 */
let hapticLabel: HTMLLabelElement | null = null
function iosHaptic() {
  if (typeof document === 'undefined') return
  if (!hapticLabel || !hapticLabel.isConnected) {
    const label = document.createElement('label')
    label.setAttribute('aria-hidden', 'true')
    label.style.cssText = 'position:fixed;width:1px;height:1px;overflow:hidden;opacity:0;pointer-events:none;left:-10px;top:0'
    const input = document.createElement('input')
    input.type = 'checkbox'
    input.setAttribute('switch', '')
    input.tabIndex = -1
    label.appendChild(input)
    document.body.appendChild(label)
    hapticLabel = label
  }
  hapticLabel.click()
}

function tone(ac: AudioContext, freq: number, start: number, dur: number, type: OscillatorType, gain = 0.12) {
  const o = ac.createOscillator()
  const g = ac.createGain()
  o.type = type
  o.frequency.setValueAtTime(freq, ac.currentTime + start)
  g.gain.setValueAtTime(0.0001, ac.currentTime + start)
  g.gain.exponentialRampToValueAtTime(gain, ac.currentTime + start + 0.012)
  g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + start + dur)
  o.connect(g).connect(ac.destination)
  o.start(ac.currentTime + start)
  o.stop(ac.currentTime + start + dur + 0.02)
}

/** [주파수(Hz), 시작(초), 길이(초), 파형] */
const NOTES: Record<FeedbackKind, Array<[number, number, number, OscillatorType]>> = {
  correct: [
    [784, 0, 0.11, 'sine'],
    [1175, 0.08, 0.16, 'sine'],
  ],
  wrong: [
    [330, 0, 0.13, 'triangle'],
    [247, 0.1, 0.18, 'triangle'],
  ],
  combo: [
    [659, 0, 0.09, 'sine'],
    [880, 0.07, 0.09, 'sine'],
    [1319, 0.14, 0.16, 'sine'],
  ],
  graduate: [
    [523, 0, 0.1, 'sine'],
    [784, 0.08, 0.1, 'sine'],
    [1047, 0.16, 0.12, 'sine'],
    [1568, 0.26, 0.2, 'sine'],
  ],
  goal: [
    [587, 0, 0.1, 'sine'],
    [880, 0.09, 0.1, 'sine'],
    [1175, 0.18, 0.24, 'sine'],
  ],
  tap: [[1400, 0, 0.03, 'sine']],
}

const VIBES: Record<FeedbackKind, number | number[]> = {
  correct: 18,
  wrong: [30, 40, 30],
  combo: [15, 30, 15],
  graduate: [20, 40, 20, 40, 40],
  goal: [30, 50, 60],
  tap: 8,
}

export function feedback(kind: FeedbackKind, opts: { sound: boolean; vibration: boolean }) {
  if (opts.sound) {
    withAudio((ac) => {
      for (const [f, st, d, t] of NOTES[kind]) tone(ac, f, st, d, t)
    })
  }
  if (opts.vibration && typeof navigator !== 'undefined') {
    if (typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate(VIBES[kind])
      } catch {
        /* 진동을 막은 기기 */
      }
    } else {
      iosHaptic()
    }
  }
}
