import type { Question } from '../data/schema'
import { subjectLabel, topicByKey } from '../data/topics'

/** 검색: "2026-2-17"·"2026 2회 17" → 그 문제 / 과목·유형 이름 / 문장·해설 속 낱말 */
export function searchQuestions(questions: Question[], query: string): Question[] {
  const s = query.trim().toLowerCase()
  if (!s) return []
  const exact = questions.filter((q) => q.id === s)
  if (exact.length) return exact
  const ref = s.match(/^(\d{4})\s*년?\s*([\d·]+)\s*회\s*(\d{1,3})\s*번?$/)
  if (ref) return questions.filter((q) => q.exam && String(q.exam.year) === ref[1] && q.exam.round === ref[2] && q.exam.no === Number(ref[3]))
  const words = s.split(/\s+/)
  const score = (q: Question) => {
    const tags = [subjectLabel(q.subject), topicByKey(q.topic)?.name ?? '', q.oldSubject ?? '', q.exam ? `${q.exam.year}년 ${q.exam.round}회` : '', q.collection ?? ''].join(' ').toLowerCase()
    const text = `${q.stem} ${q.body ?? ''} ${q.choices.map((c) => c.text).join(' ')}`.toLowerCase()
    const ex = [...q.explanation.correct, ...Object.values(q.explanation.wrong)].join(' ').toLowerCase()
    let sc = 0
    for (const w of words) {
      if (tags.includes(w)) sc += 3
      else if (text.includes(w)) sc += 2
      else if (ex.includes(w)) sc += 1
      else return 0
    }
    return sc
  }
  return questions
    .map((q, i) => ({ q, i, sc: score(q) }))
    .filter((x) => x.sc > 0)
    .sort((a, b) => b.sc - a.sc || a.i - b.i)
    .map((x) => x.q)
}
