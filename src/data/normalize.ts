/**
 * PDF에서 뽑은 문장을 자동으로 다듬는다 (뜻은 바꾸지 않음).
 * - 줄바꿈·여러 칸 띄어쓰기 정리
 * - 전각 기호(＝ ＋)를 보통 기호로
 */
const FIXES: Array<[RegExp, string]> = [
  [/＝/g, '='],
  [/＋/g, '+'],
]

export function normalizeText(input: string): string {
  let s = input.replace(/[ \t\r\n]+/g, ' ').trim()
  for (const [re, to] of FIXES) s = s.replace(re, to)
  return s
}

/** 줄바꿈을 살리는 글(박스·코드): 줄마다 끝 빈칸만 지우고 전각 기호를 바꾼다 */
export function normalizeBlock(input: string): string {
  return input
    .split('\n')
    .map((l) => l.replace(/＝/g, '=').replace(/＋/g, '+').replace(/\s+$/, ''))
    .join('\n')
}

/** 같은 문제 찾기용 열쇠: 빈칸·문장부호를 모두 지운 글 */
export function dupKey(stem: string, choices: string[]): string {
  const k = (s: string) => s.replace(/[\s.,·ㆍ'"‘’“”()[\]{}:;?!~-]/g, '').toLowerCase()
  return `${k(stem)}|${choices.map(k).sort().join('|')}`
}
