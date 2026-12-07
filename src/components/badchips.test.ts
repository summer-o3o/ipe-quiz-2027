import { describe, expect, it } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { ChoiceCard } from './ChoiceCard'
import { ExplanationView } from './Explanation'
import type { Question } from '../data/schema'
import raw from '../../public/data/questions.json?raw'

const bank = JSON.parse(raw) as { questions: Question[] }
const chips = (html: string) => [...html.matchAll(/data-bad-chip="true">([^<]*)</g)].map((m) => m[1])
const keyChips = (html: string) => [...html.matchAll(/data-key-chip="true">([^<]*)</g)].map((m) => m[1])

// 오답 보기의 빨간 키워드가 해설 글에 그대로 없는 문제를 하나 고른다
const missing = (x: Question, l: string) => (x.keys?.choices[l] ?? []).some((k) => !x.explanation.wrong[l]?.includes(k))
const q = bank.questions.find((x) => x.choices.some((c) => !x.answer.includes(c.label) && missing(x, c.label)))!
const wrongChoice = q.choices.find((c) => !q.answer.includes(c.label) && missing(q, c.label))!
const wrongLabel = wrongChoice.label
const wrongKeys = q.keys!.choices[wrongLabel]

describe('오답 해설 빨간 키워드 칩', () => {
  it('문제를 풀기 전(확인 전) 보기 카드에는 칩이 없음', () => {
    const html = renderToStaticMarkup(createElement(ChoiceCard, { choice: wrongChoice, mark: 'none' }))
    expect(chips(html)).toEqual([])
  })

  it('확인 뒤 오답 보기 카드의 해설 앞에 빨간 키워드 칩이 보임', () => {
    const html = renderToStaticMarkup(
      createElement(ChoiceCard, { choice: wrongChoice, mark: 'wrong', marks: wrongKeys, tone: 'bad', reason: q.explanation.wrong[wrongLabel] }),
    )
    const want = wrongKeys.filter((k) => !q.explanation.wrong[wrongLabel].includes(k))
    expect(want.length).toBeGreaterThan(0)
    expect(chips(html)).toEqual(want)
  })

  it('해설 안에 같은 문구가 이미 있으면 칩을 생략', () => {
    const k = wrongKeys[0]
    const html = renderToStaticMarkup(
      createElement(ChoiceCard, { choice: wrongChoice, mark: 'wrong', marks: [k], tone: 'bad', reason: `${k} 때문에 틀려요.` }),
    )
    expect(chips(html)).toEqual([])
  })

  it('해설 화면: 고른 오답·나머지 오답에 칩이 보이고, 정답 보기 키워드는 칩으로 나오지 않음', () => {
    const html = renderToStaticMarkup(createElement(ExplanationView, { q, picked: [wrongLabel] }))
    const shown = chips(html)
    expect(shown.length).toBeGreaterThan(0)
    const wrongAll = q.choices.filter((c) => !q.answer.includes(c.label)).flatMap((c) => q.keys!.choices[c.label] ?? [])
    for (const l of q.answer) for (const k of q.keys!.choices[l] ?? []) if (!wrongAll.includes(k)) expect(shown).not.toContain(k)
  })
})

// 정답 보기 키워드가 정답 해설 줄에 그대로 없는 문제
const qa = bank.questions.find((x) => x.answer.some((l) => (x.keys?.choices[l] ?? []).some((k) => !x.explanation.correct.join('\n').includes(k))))!
const ansLabel = qa.answer[0]
const ansChoice = qa.choices.find((c) => c.label === ansLabel)!
const ansReason = { title: '정답 이유', lines: qa.explanation.correct, answers: qa.answer.map((l) => ({ label: l, keys: qa.keys!.choices[l] ?? [] })) }

describe('정답 해설 노란 키워드 칩', () => {
  it('문제를 풀기 전(확인 전) 정답 보기 카드에는 노란 칩이 없음', () => {
    const html = renderToStaticMarkup(createElement(ChoiceCard, { choice: ansChoice, mark: 'none' }))
    expect(keyChips(html)).toEqual([])
  })

  it('확인 뒤 정답 이유 앞에 정답 보기 키워드가 노란 칩으로 보이고 빨간 칩은 없음', () => {
    const html = renderToStaticMarkup(createElement(ChoiceCard, { choice: ansChoice, mark: 'correct', marks: qa.keys!.choices[ansLabel], tone: 'hl', reason: ansReason }))
    const text = qa.explanation.correct.join('\n')
    const want = qa.answer.flatMap((l) => (qa.keys!.choices[l] ?? []).filter((k) => !text.includes(k)))
    expect(keyChips(html)).toEqual(want)
    expect(chips(html)).toEqual([])
  })

  it('해설 화면 정답 이유에도 노란 칩이 보임', () => {
    const html = renderToStaticMarkup(createElement(ExplanationView, { q: qa }))
    expect(keyChips(html).length).toBeGreaterThan(0)
  })
})
