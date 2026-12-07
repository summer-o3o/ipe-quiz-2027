#!/usr/bin/env node
/**
 * 반응형·장면 검사 (puppeteer-core + 설치된 Chrome).
 * 1) 여러 화면 폭(320~1920 + 폰 가로)에서 화면마다 가로 스크롤이 없는지, 글자·버튼이 화면 밖으로 잘리지 않는지,
 *    문제 글 줄 길이가 70ch를 넘지 않는지 검사
 * 2) 꼭 볼 장면 ①~⑩을 폰·태블릿·노트북 크기로 shots/ 에 저장
 * 3) 재미 요소 검사: 움직임 길이, 실전 모드에서 효과 꺼짐, 동작 줄이기에서 움직임 줄어듦
 * 4) 흐름 검사: 오답노트 졸업 + 새로 고침 유지, 실전 이어 풀기(새로 고침 후 답·남은 시간 유지)
 *
 * 사용: npm run build && npm run shots   (결과: shots/*.png, shots/report.json, 문제가 있으면 종료 코드 1)
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { spawn } from 'node:child_process'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import puppeteer from 'puppeteer-core'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const OUT = join(ROOT, 'shots')
const PORT = 4890
const BASE = `http://127.0.0.1:${PORT}`
const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const KEY = 'ipe-quiz/progress'
mkdirSync(OUT, { recursive: true })

const bank = JSON.parse(readFileSync(join(ROOT, 'dist/data/questions.json'), 'utf8'))
const Q = bank.questions
const single = Q.find((q) => q.pick === 1 && !q.mismatch && q.choices.length === 4) ?? Q[0]
const multi = Q.find((q) => q.pick === 2)
const mismatch = Q.find((q) => q.mismatch)
const wrongOf = (q) => q.choices.find((c) => !q.answer.includes(c.label)).label

const problems = []
const notes = []
const fail = (m) => {
  problems.push(m)
  console.log('  ✕', m)
}
const ok = (m) => {
  notes.push(m)
  console.log('  ✓', m)
}

function day(offset) {
  const d = new Date()
  d.setDate(d.getDate() - offset)
  const p = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

/** 화면 확인용 기록 (스트릭 4일, 오답노트, 진행 중 실전, 지난 결과) */
function seed(extra = {}) {
  const now = new Date().toISOString()
  const ids = Q.map((q) => q.id)
  const stats = {}
  ids.slice(0, 16).forEach((id, i) => {
    stats[id] = { seen: 2, correct: i % 3 === 0 ? 0 : 2, wrong: i % 3 === 0 ? 2 : 0, lastAt: now, lastCorrect: i % 3 !== 0, lastPicked: ['A'] }
  })
  const note = {}
  ids.slice(0, 6).forEach((id, i) => {
    note[id] = { addedAt: now, wrongCount: 3 - (i % 3), lastAt: now, wrongPicks: [['A'], ['B']], streak: i === 1 ? 1 : 0, manual: i === 4, ...(i === 5 ? { graduatedAt: now } : {}) }
  })
  const examQ = ids.slice(0, Math.min(65, ids.length))
  const answers = Object.fromEntries(examQ.slice(0, Math.ceil(examQ.length * 0.6)).map((id, i) => [id, i % 4 === 0 ? ['B'] : Q.find((q) => q.id === id).answer]))
  return {
    stats,
    note,
    memos: { [ids[0]]: '전송 가속 = 엣지 경유 업로드' },
    days: { [day(3)]: { answered: 30, correct: 22, xp: 270, goalBonus: true }, [day(2)]: { answered: 18, correct: 12, xp: 120, goalBonus: false }, [day(1)]: { answered: 35, correct: 29, xp: 340, goalBonus: true }, [day(0)]: { answered: 12, correct: 9, xp: 90, goalBonus: false } },
    xpTotal: 1820,
    sessions: [
      { id: 'set-demo', kind: 'random', startedAt: now, finishedAt: now, durationMs: 98 * 60000, qids: examQ, answers, correct: Object.entries(answers).filter(([id, a]) => Q.find((q) => q.id === id).answer.join() === a.join()).length, total: examQ.length, score: 64.6, bestCombo: 7, xp: 0, noteAdded: 9 },
    ],
    activeExam: { kind: 'random', qids: examQ, answers: Object.fromEntries(Object.entries(answers).slice(0, 8)), checked: {}, flags: [examQ[2], examQ[5]], index: 3, startedAt: now, remainingMs: 5_612_000, totalMs: 7_800_000, elapsedMs: 2_188_000, results: [], xp: 0, noteAdded: 0 },
    singleCursor: 0,
    newCursor: 0,
    settings: { examMinutes: 130, passPercent: 72, dailyGoal: 30, sound: false, vibration: false, theme: 'light' },
    lastBackupAt: new Date(Date.now() - 2 * 86400000).toISOString(),
    seenDataVersion: bank.version,
    seenQuestionCount: Q.length,
    ...extra,
  }
}

const VIEWS = {
  phone: { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  tablet: { width: 820, height: 1180, deviceScaleFactor: 1.5, isMobile: true, hasTouch: true },
  laptop: { width: 1440, height: 900, deviceScaleFactor: 1 },
}

async function newPage(browser, view, state) {
  const ctx = await browser.createBrowserContext()
  const page = await ctx.newPage()
  await page.setViewport(view)
  // 앱이 뜨지 않는 같은 출처 주소에서 기록을 넣는다 (앱이 켜지면서 덮어쓰는 경쟁을 피함)
  await page.goto(`${BASE}/manifest.webmanifest`, { waitUntil: 'domcontentloaded' })
  await page.evaluate((k, s) => localStorage.setItem(k, JSON.stringify({ state: s, version: 3 })), KEY, state)
  return { ctx, page }
}

async function go(page, hash) {
  await page.goto(`${BASE}/?r=${Date.now()}#${hash}`, { waitUntil: 'networkidle0' })
  await page.waitForFunction(() => !document.body.innerText.includes('불러오는 중'), { timeout: 10000 })
  await sleep(250)
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function clickChoice(page, label) {
  await page.evaluate((l) => {
    const btn = [...document.querySelectorAll('[role=group][aria-label="보기"] button')].find((b) => b.querySelector('.sr-only')?.textContent?.startsWith(l + '.'))
    btn?.click()
  }, label)
  await sleep(60)
}
async function clickText(page, text) {
  const done = await page.evaluate((t) => {
    const el = [...document.querySelectorAll('button, a')].find((b) => b.textContent?.trim().startsWith(t))
    el?.click()
    return !!el
  }, text)
  if (!done) throw new Error(`버튼 없음: ${text}`)
  await sleep(120)
}

/** 가로 스크롤·잘림·글 줄 길이 검사 */
async function layoutCheck(page, label) {
  const r = await page.evaluate(() => {
    const de = document.documentElement
    const vw = de.clientWidth
    const overflowX = de.scrollWidth - vw
    const clipped = []
    for (const el of document.querySelectorAll('button, a, h1, h2, p, span, li, input')) {
      const rc = el.getBoundingClientRect()
      if (rc.width === 0 || rc.height === 0) continue
      const st = getComputedStyle(el)
      if (st.visibility === 'hidden' || el.closest('.sr-only')) continue
      if (rc.right > vw + 1 || rc.left < -1) clipped.push(`${el.tagName}.${(el.className || '').toString().slice(0, 30)} "${el.textContent.trim().slice(0, 20)}" ${Math.round(rc.left)}~${Math.round(rc.right)}`)
    }
    // 문제 글 줄 길이: .prose-q 폭을 '0' 글자 폭(ch)으로 나눔
    let maxCh = 0
    for (const el of document.querySelectorAll('.prose-q')) {
      const probe = document.createElement('span')
      probe.textContent = '0'
      probe.style.position = 'absolute'
      el.appendChild(probe)
      const ch = probe.getBoundingClientRect().width
      probe.remove()
      if (ch > 0) maxCh = Math.max(maxCh, el.getBoundingClientRect().width / ch)
    }
    return { overflowX, clipped: clipped.slice(0, 5), maxCh: Math.round(maxCh) }
  })
  if (r.overflowX > 1) fail(`${label}: 가로 스크롤 ${r.overflowX}px`)
  if (r.clipped.length) fail(`${label}: 화면 밖으로 잘린 요소 ${r.clipped.join(' | ')}`)
  if (r.maxCh > 71) fail(`${label}: 글 줄이 ${r.maxCh}ch (70ch 초과)`)
  return r
}

async function shot(page, name) {
  await page.screenshot({ path: join(OUT, `${name}.png`), fullPage: false })
}

async function main() {
  const server = spawn(process.execPath, [join(ROOT, 'tools/static-server.mjs'), String(PORT), join(ROOT, 'dist'), '127.0.0.1'], { stdio: 'ignore' })
  await sleep(400)
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--no-first-run', '--no-default-browser-check'] })
  try {
    // 1) 폭별 가로 스크롤 검사
    console.log('\n[반응형] 폭별 검사')
    const widths = [320, 375, 390, 430, 600, 768, 1024, 1280, 1440, 1920]
    const sizes = [...widths.map((w) => ({ width: w, height: w < 700 ? 800 : 1000, label: `${w}` })), { width: 844, height: 390, label: '폰 가로 844x390' }, { width: 932, height: 430, label: '폰 가로 932x430' }]
    const routes = [
      ['/', '홈'],
      ['/new', '새 기출만(예전 주소)'],
      ['/exam', '실전 세트'],
      ['/topic', '유형별 풀기'],
      ['/topic/run?t=s3', '유형별 풀기 문제'],
      ['/exam/run', '실전 풀기'],
      ['/result/set-demo', '실전 결과'],
      ['/review', '오답노트'],
      ['/stats', '기록'],
      ['/settings', '설정'],
      ['/search?q=S3', '검색'],
      [`/q/${single.id}`, '문제 보기'],
    ]
    const widthReport = []
    for (const s of sizes) {
      const { ctx, page } = await newPage(browser, { width: s.width, height: s.height, deviceScaleFactor: 1, isMobile: s.width < 1000, hasTouch: s.width < 1000 }, seed())
      let worst = 0
      for (const [hash, name] of routes) {
        await go(page, hash)
        const r = await layoutCheck(page, `${s.label} ${name}`)
        worst = Math.max(worst, r.maxCh)
      }
      // 한 문제씩: 확인 뒤 결과 시트까지
      await go(page, `/single?q=${single.id}`)
      await clickChoice(page, wrongOf(single))
      await clickText(page, '확인')
      await sleep(400)
      const r = await layoutCheck(page, `${s.label} 오답 시트`)
      worst = Math.max(worst, r.maxCh)
      widthReport.push({ size: s.label, maxCh: worst })
      await ctx.close()
    }
    ok(`폭 ${sizes.map((s) => s.label).join(', ')} 검사 끝 (문제 글 최대 ${Math.max(...widthReport.map((w) => w.maxCh))}ch)`)

    // 2) 장면 ①~⑩
    console.log('\n[장면] shots/')
    for (const [vname, view] of Object.entries(VIEWS)) {
      const { ctx, page } = await newPage(browser, view, seed())
      // ① 홈
      await go(page, '/')
      await shot(page, `01-home-${vname}`)
      // ①-2 새 기출만: 한 문제씩·실전 모드에서 범위를 "새 기출만"으로
      await go(page, '/single')
      await clickText(page, 'NEW새 기출만')
      await sleep(300)
      await shot(page, `01b-new-only-${vname}`)
      await go(page, '/exam')
      await clickText(page, 'NEW새 기출만')
      await sleep(200)
      await shot(page, `01c-exam-new-${vname}`)
      await clickText(page, '전체')
      // ①-3 유형별 풀기: 유형 목록(새 기출만) → 한 유형 풀기
      await go(page, '/topic')
      await clickText(page, 'NEW새 기출만')
      await sleep(200)
      await shot(page, `01d-topic-new-${vname}`)
      await clickText(page, '전체')
      await sleep(150)
      await shot(page, `01d-topic-${vname}`)
      await go(page, '/topic/run?t=network')
      await shot(page, `01e-topic-run-${vname}`)
      await go(page, '/single')
      await clickText(page, '전체')
      // ② 정답 시트
      await go(page, `/single?q=${single.id}`)
      await clickChoice(page, single.answer[0])
      await shot(page, `02a-selected-${vname}`)
      await clickText(page, '확인')
      await sleep(450)
      await shot(page, `02-correct-${vname}`)
      if (vname === 'phone') {
        const why = await page.evaluate(() => !!document.querySelector('[data-mark="correct"] [data-why="correct"]'))
        if (why) ok('정답 이유가 정답 보기 카드 바로 아래에 나옴')
        else fail('정답 이유가 정답 보기 카드 아래에 없음')
      }
      // 형광펜·학습 포인트: Q2(S3 JSON + 운영 오버헤드 → Athena)
      if (vname === 'phone' && Q.some((x) => x.id === 'q2')) {
        const q2 = Q.find((x) => x.id === 'q2')
        await go(page, '/single?q=q2')
        await clickChoice(page, wrongOf(q2))
        await clickText(page, '확인')
        await sleep(700)
        const hl = await page.evaluate(() => ({
          stem: document.querySelectorAll('main .prose-q > p mark.hl').length,
          answer: document.querySelectorAll('[data-mark="answer"] mark.hl, [data-mark="correct"] mark.hl, [data-mark="missed"] mark.hl').length,
          wrong: document.querySelectorAll('[data-mark="wrong"] mark.hl, [data-mark="none"] mark.hl').length,
          points: !!document.querySelector('[data-points]'),
        }))
        if (hl.stem > 0 && hl.answer > 0 && hl.wrong === 0 && hl.points) ok(`형광펜: 문제 글 ${hl.stem}곳 · 정답 보기 ${hl.answer}곳 · 오답 보기 0곳, 학습 포인트 나옴`)
        else fail(`형광펜 이상: ${JSON.stringify(hl)}`)
        await page.evaluate(() => document.querySelector('[data-points]')?.scrollIntoView({ block: 'center' }))
        await sleep(200)
        await shot(page, `14-highlight-${vname}`)
        // 해설을 읽느라 내리면 문제 글이 한 줄로 따라오고, 누르면 전체 펼침
        await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
        await sleep(400)
        const bar = await page.evaluate(() => {
          const el = document.querySelector('[data-sticky-stem] button')
          if (!el) return null
          const r = el.getBoundingClientRect()
          return { top: Math.round(r.top), h: Math.round(r.height), expanded: el.getAttribute('aria-expanded') }
        })
        await shot(page, `15a-sticky-stem-${vname}`)
        await page.click('[data-sticky-stem] button')
        await sleep(250)
        const open = await page.evaluate(() => {
          const el = document.querySelector('[data-sticky-stem] button')
          return { h: Math.round(el.getBoundingClientRect().height), expanded: el.getAttribute('aria-expanded') }
        })
        await shot(page, `15b-sticky-stem-open-${vname}`)
        if (bar && bar.top < 160 && bar.h < 70 && bar.expanded === 'false' && open.expanded === 'true' && open.h > bar.h) ok(`문제 글 따라오기: 내리면 위에 한 줄(${bar.h}px), 누르면 펼침(${open.h}px)`)
        else fail(`문제 글 따라오기 이상: ${JSON.stringify({ bar, open })}`)
      }
      // ③ 오답 시트
      await go(page, `/single?q=${single.id}`)
      await clickChoice(page, wrongOf(single))
      await clickText(page, '확인')
      await sleep(700)
      await shot(page, `03-wrong-${vname}`)
      // ④ 정답 2개 중 1개만
      if (multi) {
        await go(page, `/single?q=${multi.id}`)
        await clickChoice(page, multi.answer[0])
        const other = multi.choices.find((c) => !multi.answer.includes(c.label)).label
        await clickChoice(page, other)
        await clickText(page, '확인')
        await sleep(700)
        await shot(page, `04-partial-${vname}`)
      }
      // ⑤ PDF 정답과 다름
      if (mismatch) {
        await go(page, `/single?q=${mismatch.id}`)
        await clickChoice(page, mismatch.mismatch.pdfAnswer[0])
        await clickText(page, '확인')
        await sleep(600)
        await shot(page, `05-mismatch-${vname}`)
      }
      // ⑥ 실전 번호표·깃발·타이머
      await go(page, '/exam/run')
      if (vname === 'phone') {
        await clickText(page, '번호표')
        await sleep(200)
      }
      await shot(page, `06-exam-${vname}`)
      // ⑦ 실전 결과
      await go(page, '/result/set-demo')
      await shot(page, `07-result-${vname}`)
      // ⑧ 오답노트 목록
      await go(page, '/review')
      await shot(page, `08a-note-${vname}`)
      await clickText(page, '유형별')
      await sleep(200)
      await shot(page, `08e-note-topic-${vname}`)
      await ctx.close()
    }

    // ⑧ 졸업 · ⑩ 콤보 · 세션 카드 (폰)
    {
      const ids = Q.map((q) => q.id)
      const target = ids[0]
      const st = seed({ note: { [target]: { addedAt: new Date().toISOString(), wrongCount: 2, lastAt: new Date().toISOString(), wrongPicks: [['B']], streak: 1, manual: false } } })
      const { ctx, page } = await newPage(browser, VIEWS.phone, st)
      await go(page, `/review/run?ids=${target}`)
      await shot(page, `08b-review-run-phone`)
      const q = Q.find((x) => x.id === target)
      for (const l of q.answer) await clickChoice(page, l)
      await clickText(page, '확인')
      await sleep(500)
      await shot(page, `08c-graduate-phone`)
      // 새로 고침 뒤에도 졸업 유지
      await page.reload({ waitUntil: 'networkidle0' })
      const grad = await page.evaluate((k, id) => JSON.parse(localStorage.getItem(k)).state.note[id]?.graduatedAt, KEY, target)
      if (grad) ok('오답노트: 2번째 연속 정답에서 졸업, 새로 고침 뒤에도 유지')
      else fail('오답노트 졸업이 저장되지 않음')
      await go(page, '/review')
      await clickText(page, '졸업')
      await sleep(200)
      await shot(page, `08d-graduated-list-phone`)

      // ⑩ 콤보 3 + 세션 결과 카드
      await go(page, `/single?q=${ids[0]}`)
      for (let i = 0; i < 3; i++) {
        const cur = await page.evaluate(() => document.querySelector('main p')?.textContent ?? '')
        // "Q1"이 "Q12"에도 걸리지 않게 앞의 번호를 정확히 맞춘다
        const num = Number(cur.match(/Q(\d+)/)?.[1])
        const qq = Q.find((x) => x.numbers[0] === num)
        for (const l of qq.answer) await clickChoice(page, l)
        await clickText(page, '확인')
        await sleep(i === 2 ? 350 : 200)
        if (i === 2) await shot(page, `10a-combo-phone`)
        await clickText(page, i === 2 ? '계속' : '계속')
      }
      const badge = await page.evaluate(() => document.querySelector('[aria-label$="콤보"]')?.getAttribute('aria-label'))
      if (badge === '3콤보') ok('콤보 배지: 3연속 정답에서 "3콤보"')
      else fail(`콤보 배지 이상: ${badge}`)
      await page.click('button[aria-label="그만 풀기"]')
      await sleep(400)
      await shot(page, `10b-session-card-phone`)
      await ctx.close()
    }

    // 효과음·진동: 문제를 나갔다가 다시 들어와도 나는지 (소리 장치·진동 호출 수 세기)
    {
      const st = seed()
      st.settings.sound = true
      st.settings.vibration = true
      const { ctx, page } = await newPage(browser, VIEWS.phone, st)
      await page.evaluateOnNewDocument(() => {
        window.__osc = 0
        window.__vib = 0
        const start = OscillatorNode.prototype.start
        OscillatorNode.prototype.start = function (...a) {
          window.__osc++
          return start.apply(this, a)
        }
        Object.defineProperty(navigator, 'vibrate', { value: () => ++window.__vib > 0, configurable: true })
      })
      const answerOne = async () => {
        const cur = await page.evaluate(() => document.querySelector('main p')?.textContent ?? '')
        const qq = Q.find((x) => x.numbers[0] === Number(cur.match(/Q(\d+)/)?.[1]))
        for (const l of qq.answer) await clickChoice(page, l)
        await clickText(page, '확인')
        await sleep(400)
        return page.evaluate(() => ({ osc: window.__osc, vib: window.__vib }))
      }
      await go(page, '/single')
      const a = await answerOne()
      await page.click('button[aria-label="그만 풀기"]')
      await sleep(300)
      await clickText(page, '홈으로')
      await sleep(200)
      // 앱이 뒤로 갔다 돌아온 것처럼 (소리 장치를 닫았다가 다시 만드는지)
      await page.evaluate(() => {
        Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true })
        document.dispatchEvent(new Event('visibilitychange'))
        Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true })
        document.dispatchEvent(new Event('visibilitychange'))
      })
      // 새로 고침 없이 앱 안에서 다시 들어감
      await page.evaluate(() => {
        location.hash = '#/single'
      })
      await sleep(500)
      const before = await page.evaluate(() => ({ osc: window.__osc, vib: window.__vib }))
      const b = await answerOne()
      if (a.osc > 0 && a.vib > 0 && b.osc > before.osc && b.vib > before.vib) ok(`효과음·진동: 다시 들어와서도 남 (처음 소리 ${a.osc}·진동 ${a.vib}, 다시 소리 ${b.osc - before.osc}·진동 ${b.vib - before.vib})`)
      else fail(`효과음·진동이 다시 들어온 뒤 안 남: 처음 ${JSON.stringify(a)}, 전 ${JSON.stringify(before)}, 뒤 ${JSON.stringify(b)}`)
      await ctx.close()
    }

    // 범위 기본값·고정: 처음엔 새 기출만, 전체를 누르고 껐다 켜면 전체, 새 기출만을 누르고 껐다 켜면 새 기출만
    {
      const st = seed()
      // 오답노트에도 범위 버튼이 보이게 새 기출 문제 하나를 넣는다
      const nq = Q.find((q) => q.flags.new)
      st.note[nq.id] = { addedAt: new Date().toISOString(), wrongCount: 1, lastAt: new Date().toISOString(), wrongPicks: [['A']], streak: 0, manual: false }
      const { ctx, page } = await newPage(browser, VIEWS.phone, st)
      const selected = () => page.evaluate(() => document.querySelector('[role=radiogroup] [aria-checked="true"]')?.textContent?.trim() ?? '')
      const bad = []
      for (const [path, name] of [['/exam', '실전 모드'], ['/topic', '유형별 풀기'], ['/single', '한 문제씩'], ['/review', '오답노트']]) {
        await go(page, path)
        if (!(await selected()).includes('새 기출만')) bad.push(`${name} 기본값`)
        await clickText(page, '전체')
        await go(page, path) // 껐다 켜기 (새로 고침)
        if (!(await selected()).startsWith('전체')) bad.push(`${name} 전체 고정`)
        await clickText(page, 'NEW새 기출만')
        await go(page, path)
        if (!(await selected()).includes('새 기출만')) bad.push(`${name} 새 기출만 고정`)
      }
      if (bad.length) fail(`범위 기본값·고정 이상: ${bad.join(', ')}`)
      else ok('범위: 4개 모드 모두 기본 새 기출만, 누른 탭(전체/새 기출만)이 껐다 켜도 유지')
      await ctx.close()
    }

    // ⑨ 다크 모드
    {
      const st = seed()
      st.settings.theme = 'dark'
      for (const [vname, view] of Object.entries(VIEWS)) {
        const { ctx, page } = await newPage(browser, view, st)
        await go(page, '/')
        await shot(page, `09a-dark-home-${vname}`)
        await go(page, `/single?q=${single.id}`)
        await clickChoice(page, wrongOf(single))
        await clickText(page, '확인')
        await sleep(700)
        await shot(page, `09b-dark-wrong-${vname}`)
        await ctx.close()
      }
    }

    // 3) 재미 요소 검사
    console.log('\n[재미 요소]')
    {
      const { ctx, page } = await newPage(browser, VIEWS.phone, seed())
      await go(page, `/single?q=${single.id}`)
      await clickChoice(page, single.answer[0])
      await clickText(page, '확인')
      await sleep(50)
      const anim = await page.evaluate(() => {
        const el = document.querySelector('[data-mark="correct"]')
        const st = el && getComputedStyle(el)
        return st ? { name: st.animationName, dur: st.animationDuration } : null
      })
      if (anim && parseFloat(anim.dur) <= 0.35) ok(`정답 움직임: ${anim.name} ${anim.dur}`)
      else fail(`정답 움직임 길이 이상 ${JSON.stringify(anim)}`)
      await go(page, `/single?q=${single.id}`)
      await clickChoice(page, wrongOf(single))
      await clickText(page, '확인')
      await sleep(50)
      const anim2 = await page.evaluate(() => {
        const w = getComputedStyle(document.querySelector('[data-mark="wrong"]'))
        const a = getComputedStyle(document.querySelector('[data-mark="answer"]'))
        return { wrong: [w.animationName, w.animationDuration], answer: [a.animationName, a.animationDuration, a.animationDelay] }
      })
      if (parseFloat(anim2.wrong[1]) <= 0.35) ok(`오답 흔들림: ${anim2.wrong.join(' ')} → 정답 반짝임: ${anim2.answer.join(' ')}`)
      else fail(`오답 움직임 이상 ${JSON.stringify(anim2)}`)

      // 문구가 매번 바뀌는지
      const phrases = []
      for (let i = 0; i < 6; i++) {
        await go(page, `/single?q=${single.id}`)
        await clickChoice(page, single.answer[0])
        await clickText(page, '확인')
        await sleep(80)
        phrases.push(await page.evaluate(() => document.querySelector('[aria-label="정답 결과"] p')?.textContent?.replace('정답. ', '')))
      }
      const changes = phrases.every((p, i) => i === 0 || p !== phrases[i - 1])
      if (changes) ok(`칭찬 문구가 매번 바뀜: ${phrases.join(' / ')}`)
      else fail(`문구가 연달아 같음: ${phrases.join(' / ')}`)

      // 실전 모드: 효과 꺼짐
      await go(page, '/exam/run')
      await clickChoice(page, 'A')
      const examFx = await page.evaluate(() => [...document.querySelectorAll('[class*="animate-"]')].length + document.querySelectorAll('[aria-label$="콤보"]').length)
      if (examFx === 0) ok('실전 모드: 움직임·콤보 없음')
      else fail(`실전 모드에 효과 ${examFx}개`)
      await ctx.close()
    }
    {
      const { ctx, page } = await newPage(browser, VIEWS.phone, seed())
      await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }])
      await go(page, `/single?q=${single.id}`)
      await clickChoice(page, single.answer[0])
      await clickText(page, '확인')
      await sleep(50)
      const d = await page.evaluate(() => getComputedStyle(document.querySelector('[data-mark="correct"]')).animationDuration)
      if (parseFloat(d) < 0.01) ok(`동작 줄이기: 정답 움직임 ${d}로 줄어듦`)
      else fail(`동작 줄이기에서도 움직임 ${d}`)
      await ctx.close()
    }

    // 4) 실전 이어 풀기 (새로 고침)
    console.log('\n[실전 이어 풀기]')
    {
      const st = seed({ activeExam: undefined })
      const { ctx, page } = await newPage(browser, VIEWS.laptop, st)
      await go(page, '/exam')
      await clickText(page, '랜덤 65문제').catch(() => {})
      await sleep(300)
      if (!(await page.evaluate(() => location.hash.includes('/exam/run')))) {
        // 문제가 65개보다 적을 때: 진행 중 세트를 직접 만든다
        await page.evaluate((k, ids) => {
          const s = JSON.parse(localStorage.getItem(k))
          s.state.activeExam = { kind: 'random', qids: ids, answers: {}, checked: {}, flags: [], index: 0, startedAt: new Date().toISOString(), remainingMs: 7800000, totalMs: 7800000, elapsedMs: 0, results: [], xp: 0, noteAdded: 0 }
          localStorage.setItem(k, JSON.stringify(s))
        }, KEY, Q.slice(0, 10).map((q) => q.id))
        await go(page, '/exam/run')
      }
      await clickChoice(page, 'B')
      await clickText(page, '다음')
      await clickChoice(page, 'C')
      await page.click('button[aria-pressed]:not([data-mark])').catch(() => {})
      await sleep(2300)
      const before = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)).state.activeExam, KEY)
      await page.reload({ waitUntil: 'networkidle0' })
      await sleep(300)
      const after = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)).state.activeExam, KEY)
      const shown = await page.evaluate(() => document.querySelector('[role=timer]')?.textContent)
      const sameAnswers = JSON.stringify(before.answers) === JSON.stringify(after.answers) && Object.keys(after.answers).length === 2
      const timeKept = after.remainingMs <= before.remainingMs && before.remainingMs - after.remainingMs < 3000 && after.remainingMs < 7800000
      if (sameAnswers && timeKept && after.index === 1)
        ok(`실전 이어 풀기: 새로 고침 뒤 답 ${Object.keys(after.answers).length}개·${after.index + 1}번 문제·남은 시간 ${shown} 유지`)
      else
        fail(`실전 이어 풀기 실패 ${JSON.stringify({ before: [before.answers, before.remainingMs, before.index], after: [after.answers, after.remainingMs, after.index] })}`)
      await ctx.close()
    }

    // 5) 이어 풀기 카드 밀어서 지우기 (폰 터치)
    console.log('\n[이어 풀기 지우기]')
    {
      const { ctx, page } = await newPage(browser, VIEWS.phone, seed())
      await go(page, '/')
      const card = await page.$('a[href="#/exam/run"]')
      const box = await card.boundingBox()
      const y = box.y + box.height / 2
      // 오른쪽에서 왼쪽으로 쓸기
      const cdp = await page.createCDPSession()
      const touch = (type, x) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] })
      await touch('touchStart', box.x + box.width - 30)
      for (let i = 1; i <= 10; i++) {
        await touch('touchMove', box.x + box.width - 30 - i * 15)
        await sleep(16)
      }
      await touch('touchEnd')
      await sleep(500)
      const trash = await page.$('button[aria-label$="이어 풀기 지우기"]:not([aria-hidden="true"])')
      await shot(page, '13a-resume-swipe-phone')
      if (!trash) fail('이어 풀기: 왼쪽으로 쓸어도 휴지통이 안 보임')
      else {
        await trash.click()
        await sleep(300)
        const modal = await page.evaluate(() => document.querySelector('[role=dialog]')?.textContent ?? '')
        await shot(page, '13b-resume-delete-modal-phone')
        await page.evaluate(() => [...document.querySelectorAll('[role=dialog] button')].find((b) => b.textContent.trim() === '지우기').click())
        await sleep(300)
        const left = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)).state.activeExam, KEY)
        const stillCard = await page.$('a[href="#/exam/run"]')
        if (modal.includes('이어서 풀 수 없어요') && !left && !stillCard) ok('이어 풀기: 왼쪽으로 쓸기 → 휴지통 → "이어서 풀 수 없어요" 모달 → 지우기')
        else fail(`이어 풀기 지우기 실패 ${JSON.stringify({ modal, left: !!left, stillCard: !!stillCard })}`)
      }
      await ctx.close()
    }
  } finally {
    await browser.close()
    server.kill()
  }
  writeFileSync(join(OUT, 'report.json'), JSON.stringify({ problems, notes }, null, 1))
  console.log(problems.length ? `\n문제 ${problems.length}개` : '\n반응형·장면·흐름 검사: 문제 없음')
  process.exit(problems.length ? 1 : 0)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
