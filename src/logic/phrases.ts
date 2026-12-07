/** 칭찬·격려 문구 (이 사이트용으로 직접 쓴 문구). 같은 문구가 연달아 나오지 않게 고른다. */
export const PRAISE = [
  '완벽해요!',
  '감 잡았어요!',
  '이건 시험에 꼭 나와요',
  '정확하게 짚었어요',
  '설계자다운 선택이에요',
  '오늘 컨디션 좋은데요?',
  '깔끔한 정답이에요',
  '조건을 잘 읽었어요',
  '이 개념은 이제 내 거예요',
  '한 문제 더 가까워졌어요',
  '흔들림 없이 맞혔어요',
  '키워드를 제대로 봤어요',
] as const

export const ENCOURAGE = [
  '괜찮아요, 이제 알았잖아요',
  '다음엔 맞힐 거예요',
  '틀린 문제가 제일 많이 남아요',
  '헷갈리는 짝을 하나 찾았어요',
  '여기서 틀려서 다행이에요, 시험장 말고요',
  '천천히 다시 읽어 봐요',
  '이 함정, 다음엔 안 걸려요',
  '오답노트가 기억해 둘게요',
  '한 번 틀리면 오래 기억나요',
  '조건 한 줄만 다시 볼까요?',
  '거의 다 왔어요',
] as const

export const GRADUATE = ['졸업 축하해요!', '이 문제는 이제 완전히 내 거예요', '오답노트 탈출 성공!'] as const

export const GOAL_DONE = ['오늘 목표 달성!', '오늘 할 일 끝! 멋져요', '목표 링을 꽉 채웠어요'] as const

/** 실전 결과 화면의 점수별 짧은 문구 */
export function examMessage(score: number, pass: number): string {
  if (score >= 90) return '실전에서도 충분해요. 이 감각을 유지해요.'
  if (score >= pass + 5) return '합격선을 넉넉히 넘었어요.'
  if (score >= pass) return '합격선을 넘었어요. 틀린 문제만 한 번 더 봐요.'
  if (score >= pass - 10) return '합격선이 바로 앞이에요. 오답노트로 메워 봐요.'
  return '지금 틀린 문제가 시험 전에 채울 부분이에요.'
}

export function pickPhrase<T extends string>(list: readonly T[], last?: string, rand: () => number = Math.random): T {
  if (list.length === 1) return list[0]
  let p = list[Math.floor(rand() * list.length)]
  let guard = 0
  while (p === last && guard++ < 10) p = list[Math.floor(rand() * list.length)]
  return p
}

/** 화면을 새로 열어도 직전 문구가 다시 나오지 않게 sessionStorage에 기억해 두고 고른다 */
export function nextPhrase<T extends string>(list: readonly T[], key: string): T {
  let last: string | undefined
  try {
    last = sessionStorage.getItem(`ipe-quiz/phrase/${key}`) ?? undefined
  } catch {
    /* 저장소를 못 쓰면 매번 무작위 */
  }
  const p = pickPhrase(list, last)
  try {
    sessionStorage.setItem(`ipe-quiz/phrase/${key}`, p)
  } catch {
    /* 무시 */
  }
  return p
}
