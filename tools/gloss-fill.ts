/**
 * 해설 뜻풀이를 tools/glossary.json으로 다시 만든다 (tools/authored/*.json·tools/sets/*.json을 고침).
 * 용어집에서 만든 뜻풀이는 지우고 문맥에 맞게 다시 넣고, 사람이 쓴 뜻풀이는 남긴다. 규칙은 tools/gloss.ts.
 * 문맥(문제 글·보기)은 public/data/questions.json에서 읽으니 먼저 npm run data.
 *
 * 사용: npx tsx tools/gloss-fill.ts [--dry]
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { ROOT } from './build-data.ts'
import { loadGlossary, processGlosses } from './gloss.ts'

interface AuthoredQ { correct: string[]; wrong: Record<string, string>; answer?: string }
interface BankQ { id: string; stem: string; body?: string; answer: string[]; choices: Array<{ label: string; text: string }> }

const dry = process.argv.includes('--dry')
const book = loadGlossary(ROOT)
const bank = JSON.parse(readFileSync(join(ROOT, 'public/data/questions.json'), 'utf8')) as { questions: BankQ[] }
const byId = new Map(bank.questions.map((q) => [q.id, q]))
const samples: string[] = []
const files = ['tools/authored', 'tools/sets'].flatMap((d) => {
  const dir = join(ROOT, d)
  return existsSync(dir) ? readdirSync(dir).filter((x) => x.endsWith('.json')).sort().map((f) => join(dir, f)) : []
})
for (const p of files) {
  const data = JSON.parse(readFileSync(p, 'utf8')) as Record<string, AuthoredQ | string | { id: string }>
  const setMeta = data._set as { id: string } | undefined
  const examId = setMeta?.id ?? p.split('/').pop()!.replace(/(\.[a-z0-9]+)?\.json$/, '')
  for (const [n, a] of Object.entries(data)) {
    if (typeof a !== 'object' || n.startsWith('_')) continue
    if (!('correct' in a)) continue
    const q = byId.get(`${examId}-${n}`)
    if (!q) continue
    const ctx = [q.stem, q.body ?? '', ...q.choices.map((c) => c.text)].join('\n')
    const r = processGlosses({ correct: a.correct, wrong: a.wrong, answer: q.answer, choices: Object.fromEntries(q.choices.map((c) => [c.label, c.text])) }, book, ctx)
    const before = [...a.correct, ...Object.values(a.wrong)]
    const after = [...r.correct, ...Object.values(r.wrong)]
    before.forEach((b, i) => { if (b !== after[i]) samples.push(`${q.id}\n  전: ${b}\n  후: ${after[i]}`) })
    a.correct = r.correct
    a.wrong = r.wrong
  }
  if (!dry) writeFileSync(p, JSON.stringify(data, null, 2) + '\n')
}
mkdirSync(join(ROOT, 'tools/raw'), { recursive: true })
writeFileSync(join(ROOT, 'tools/raw/gloss-diff.txt'), samples.join('\n') + '\n')
console.log(`바뀐 줄 ${samples.length} (전/후: tools/raw/gloss-diff.txt)`)
