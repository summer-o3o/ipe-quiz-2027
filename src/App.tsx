import { AnimatePresence, motion, MotionConfig } from 'motion/react'
import { useEffect } from 'react'
import { HashRouter, NavLink, Route, Routes, useLocation } from 'react-router'
import { useBank } from './data/bank'
import { ExamResult } from './components/ExamResult'
import { Home } from './components/Home'
import { DailyRun, ExamHome, ExamRun, FrequentHome, FrequentRun, ReviewRun, SingleRun, ThemeHome, ThemeRun, TopicHome, TopicRun, YearDetail, YearHome, YearRun } from './components/Modes'
import { QuestionDetail, Search } from './components/Search'
import { SettingsScreen } from './components/Settings'
import { Stats } from './components/Stats'
import { cx } from './lib/cx'
import { WrongNote } from './components/WrongNote'
import { activeNoteIds } from './logic/progress'
import { useProgress } from './store/progress'

/** 아래 탭 (공부 화면에서는 숨김) */
function TabBar() {
  const { pathname } = useLocation()
  const noteCount = useProgress((s) => activeNoteIds(s.note).length)
  const hide = /\/(run|result)|^\/single|^\/daily|^\/q\//.test(pathname)
  if (hide) return null
  const tabs = [
    ['/', '홈'],
    ['/review', `오답노트${noteCount ? ` ${noteCount}` : ''}`],
    ['/stats', '기록'],
    ['/settings', '설정'],
  ] as const
  return (
    <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-bg/95 backdrop-blur pb-safe" aria-label="주 메뉴">
      <ul className="mx-auto grid w-full max-w-[min(100%,40rem)] grid-cols-4 px-2 pt-1">
        {tabs.map(([to, label]) => (
          <li key={to}>
            <NavLink
              to={to}
              end={to === '/'}
              className={({ isActive }) => cx('flex min-h-12 items-center justify-center rounded-xl text-sm font-bold', isActive ? 'text-primary' : 'text-muted')}
            >
              {label}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  )
}

/** 새 문제 묶음이 추가되면 한 번 알려 준다 */
function UpdateToast() {
  const msg = useBank((s) => s.notice)
  const clear = useBank((s) => s.clearNotice)
  useEffect(() => {
    if (!msg) return
    const t = setTimeout(clear, 6000)
    return () => clearTimeout(t)
  }, [msg, clear])
  return (
    <AnimatePresence>
      {msg && (
        <motion.div
          role="status"
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -20 }}
          transition={{ duration: 0.25 }}
          className="fixed inset-x-0 top-0 z-[70] flex justify-center p-3 pt-[max(0.75rem,env(safe-area-inset-top))]"
        >
          <button type="button" onClick={clear} className="rounded-2xl bg-ink px-5 py-3 font-semibold text-bg shadow-xl">
            🎉 {msg}
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

function useTheme() {
  const theme = useProgress((s) => s.settings.theme)
  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const apply = () => {
      const dark = theme === 'dark' || (theme === 'system' && mq.matches)
      document.documentElement.classList.toggle('dark', dark)
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#101216' : '#ffffff')
    }
    apply()
    mq.addEventListener('change', apply)
    return () => mq.removeEventListener('change', apply)
  }, [theme])
}

function Loader() {
  const status = useBank((s) => s.status)
  const error = useBank((s) => s.error)
  if (status === 'error')
    return (
      <div className="grid min-h-dvh place-items-center p-gutter text-center">
        <div>
          <p className="text-lg font-bold">문제를 불러오지 못했어요</p>
          <p className="mt-1 text-sm text-muted">{error}</p>
          <button type="button" className="mt-4 min-h-11 rounded-2xl bg-primary px-5 font-semibold text-on-primary" onClick={() => window.location.reload()}>
            다시 시도
          </button>
        </div>
      </div>
    )
  return <div className="grid min-h-dvh place-items-center text-muted">불러오는 중…</div>
}

export default function App() {
  const status = useBank((s) => s.status)
  const load = useBank((s) => s.load)
  useTheme()
  useEffect(() => {
    void load()
  }, [load])

  return (
    <MotionConfig reducedMotion="user">
      <HashRouter>
        {status !== 'ready' ? (
          <Loader />
        ) : (
          <>
            <Routes>
              <Route path="/" element={<Home />} />
              <Route path="/exam" element={<ExamHome />} />
              <Route path="/exam/run" element={<ExamRun />} />
              <Route path="/topic" element={<TopicHome />} />
              <Route path="/topic/run" element={<TopicRun />} />
              <Route path="/theme" element={<ThemeHome />} />
              <Route path="/theme/run" element={<ThemeRun />} />
              <Route path="/year" element={<YearHome />} />
              <Route path="/year/run" element={<YearRun />} />
              <Route path="/year/:year" element={<YearDetail />} />
              <Route path="/frequent" element={<FrequentHome />} />
              <Route path="/frequent/run" element={<FrequentRun />} />
              <Route path="/daily" element={<DailyRun />} />
              <Route path="/single" element={<SingleRun />} />
              <Route path="/review" element={<WrongNote />} />
              <Route path="/review/run" element={<ReviewRun />} />
              <Route path="/result/:id" element={<ExamResult />} />
              <Route path="/stats" element={<Stats />} />
              <Route path="/settings" element={<SettingsScreen />} />
              <Route path="/search" element={<Search />} />
              <Route path="/q/:id" element={<QuestionDetail />} />
              <Route path="*" element={<Home />} />
            </Routes>
            <TabBar />
            <UpdateToast />
          </>
        )}
      </HashRouter>
    </MotionConfig>
  )
}
