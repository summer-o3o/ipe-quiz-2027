import { describe, expect, it } from 'vitest'
import { findTerms, isAutoGloss, makeBook, pickGloss, processGlosses } from './gloss.ts'

const book = makeBook({
  terms: {
    'S3 Transfer Acceleration': { gloss: '먼 곳에서 S3로 빨리 올리는 기능' },
    S3: { gloss: '파일 저장소', aliases: ['Amazon S3'] },
    Lambda: { gloss: '서버 없이 코드 실행' },
    'SSE-S3': { gloss: 'S3가 키 관리하는 기본 암호화' },
    EC2: { gloss: 'AWS의 가상 서버' },
    '다중 AZ': {
      gloss: '여러 AZ에 나눠 두기',
      contexts: [
        { any: ['FSx'], gloss: '다른 AZ에 대기 파일 서버', tier: 0 },
        { any: ['RDS', 'DB'], gloss: '다른 AZ에 대기 DB' },
        { any: ['EC2', 'Auto Scaling'], gloss: '여러 AZ에 서버를 나눠 두기' },
      ],
    },
  },
  oldGlosses: ['다른 AZ에 대기 DB 두기'],
})
const run = (correct: string[], wrong: Record<string, string> = {}, answer = ['A'], ctx = '') => processGlosses({ answer, correct, wrong }, book, ctx)

describe('findTerms', () => {
  it('긴 이름을 먼저 잡고, 괄호 안과 다른 단어 속(SSE-S3의 S3)은 건너뛴다', () => {
    const hits = findTerms('S3 Transfer Acceleration과 SSE-S3, Lambda(S3 호출)', book.variants)
    expect(hits.map((h) => h.v.text)).toEqual(['S3 Transfer Acceleration', 'SSE-S3', 'Lambda'])
  })
})

describe('isAutoGloss', () => {
  it('용어집 뜻과 그 조합만 자동으로 본다', () => {
    expect(isAutoGloss('파일 저장소 + 서버 없이 코드 실행', book.known)).toBe(true)
    expect(isAutoGloss('S3: 파일 저장소 / Lambda: 서버 없이 코드 실행', book.known)).toBe(true)
    expect(isAutoGloss('다른 AZ에 대기 DB 두기', book.known)).toBe(true)
    expect(isAutoGloss('DynamoDB 읽기 캐시', book.known)).toBe(false)
  })
})

describe('pickGloss', () => {
  it('tier 0 문맥이 먼저, 같은 단계에선 먼저 나온 낱말', () => {
    const e = book.variants.find((v) => v.text === '다중 AZ')!.entry
    expect(pickGloss(e, ['EC2가 함께 써요', 'FSx 문제'])).toBe('다른 AZ에 대기 파일 서버')
    expect(pickGloss(e, ['RDS와 EC2'])).toBe('다른 AZ에 대기 DB')
    expect(pickGloss(e, ['EC2와 DB'])).toBe('여러 AZ에 서버를 나눠 두기')
    expect(pickGloss(e, ['아무 말'])).toBe('여러 AZ에 나눠 두기')
  })
})

describe('processGlosses', () => {
  it('굵은 묶음 용어는 뜻을 + 로 잇고, 두 번째 등장은 건너뛴다', () => {
    const r = run(['**S3 + Lambda**: 올리면 실행돼요.', 'Lambda가 처리해요.'])
    expect(r.correct).toEqual(['**S3 + Lambda**(파일 저장소 + 서버 없이 코드 실행): 올리면 실행돼요.', 'Lambda가 처리해요.'])
  })
  it('덩어리가 용어 그 자체가 아니면 "용어: 뜻"으로 어느 말의 뜻인지 밝힌다', () => {
    expect(run(['**Lambda 동시성 줄이기**: 됨', '끝']).correct[0]).toBe('**Lambda 동시성 줄이기**(Lambda: 서버 없이 코드 실행): 됨')
  })
  it('본문은 용어 바로 뒤에, 따옴표 인용은 깨지 않고 뒤에 붙인다', () => {
    const r = run(['**x**(뜻): 됨', '끝'], { A: "**y**(뜻): 'Lambda 함수'가 EC2 인스턴스에 저장해요." }, ['B'])
    expect(r.wrong.A).toBe("**y**(뜻): 'Lambda 함수'(Lambda: 서버 없이 코드 실행)가 EC2(AWS의 가상 서버) 인스턴스에 저장해요.")
  })
  it('엉뚱한 곳에 붙은 자동 뜻풀이와 문맥에 안 맞는 뜻을 다시 만든다', () => {
    const r = run(['**FSx 파일 서버**(사람이 쓴 뜻): 됨', '하나의 EC2 인스턴스에 편중(AWS의 가상 서버)됐어요. 다중 AZ(다른 AZ에 대기 DB 두기)로 둬요.'])
    expect(r.correct[1]).toBe('하나의 EC2(AWS의 가상 서버) 인스턴스에 편중됐어요. 다중 AZ(다른 AZ에 대기 파일 서버)로 둬요.')
  })
  it('사람이 쓴 뜻풀이는 남기고 빠진 용어만 덧붙인다', () => {
    expect(run(['**EC2 Docker 클러스터**(직접 꾸린 컨테이너 묶음): 됨', '끝']).correct[0]).toBe('**EC2 Docker 클러스터**(직접 꾸린 컨테이너 묶음 / EC2: AWS의 가상 서버): 됨')
  })
  it('정답 해설이 먼저 나오는 오답 해설 뒤라도 정답 줄 안에서 처음 나온 용어엔 뜻을 달고, 다시 돌려도 그대로', () => {
    const lines = { answer: ['B'], correct: ['**Lambda**(서버 없이 코드 실행): 됨', 'S3(파일 저장소)에 저장해요.'], wrong: { A: '**S3**(파일 저장소): 안 됨', C: 'S3와 Lambda는 위에서 풀었어요.' } }
    const r = processGlosses(lines, book)
    expect(r.changed).toEqual([])
  })
  it('굵은 용어가 용어집 용어 그대로면 뜻풀이를 용어집 값으로 맞춘다', () => {
    expect(run(['**Lambda**(함수): 됨', '끝']).correct[0]).toBe('**Lambda**(서버 없이 코드 실행): 됨')
  })
})

describe('3차 검수: 보기 문맥 · local 문맥 · 사람이 쓴 뜻 속 조각', () => {
  const b2 = makeBook({
    terms: {
      'Standard-IA': { gloss: '가끔 꺼내는 파일용 싼 저장 등급', contexts: [{ any: ['EFS'], gloss: '가끔 읽는 파일용 싼 EFS 등급' }, { any: ['S3'], gloss: '가끔 꺼내는 파일용 싼 저장 등급' }] },
      '프라이빗 서브넷': { gloss: '인터넷에서 직접 못 들어오는 서브넷', contexts: [{ any: ['온프레미스'], gloss: '회사 내부 네트워크', local: true }] },
      Lambda: { gloss: '서버 없이 코드 실행' },
      EC2: { gloss: 'AWS의 가상 서버' },
    },
  })
  it('정답 해설은 문제 전체보다 정답 보기 글을 먼저 문맥으로 본다', () => {
    const r = processGlosses({ answer: ['C'], correct: ['요금만 보면 Standard-IA가 더 싸요.'], wrong: {}, choices: { B: 'EFS에 저장', C: 'S3 Standard에 저장' } }, b2, 'A. EBS\nB. EFS에 저장\nC. S3 Standard에 저장')
    expect(r.correct[0]).toContain('Standard-IA(가끔 꺼내는 파일용 싼 저장 등급)')
  })
  it('local 문맥은 문제 전체 낱말로 고르지 않는다', () => {
    const r = processGlosses({ answer: ['A'], correct: ['앱은 프라이빗 서브넷에 둬요.'], wrong: {} }, b2, '온프레미스에서 옮겨요')
    expect(r.correct[0]).toContain('프라이빗 서브넷(인터넷에서 직접 못 들어오는 서브넷)')
  })
  it('사람이 쓴 뜻 속 같은 용어 조각은 하나만 남긴다', () => {
    const r = processGlosses({ answer: ['A'], correct: ['**Lambda + EC2**(둘을 묶음 / Lambda: 서버 없이 코드 실행 / EC2: AWS의 가상 서버 / Lambda: 서버 없이 코드 실행): 이유'], wrong: {} }, b2)
    expect(r.correct[0]).toBe('**Lambda + EC2**(둘을 묶음 / Lambda: 서버 없이 코드 실행 / EC2: AWS의 가상 서버): 이유')
  })
})

describe('5차 검수: 정답 줄은 앞 오답 줄과 상관없이 뜻을 단다', () => {
  it('오답 A에서 이미 풀린 용어도 정답 줄에서 처음 나오면 뜻을 붙인다', () => {
    const r = processGlosses({ answer: ['B'], correct: ['**Lambda**: 이유'], wrong: { A: 'Lambda보다 느려요.' } }, book)
    expect(r.wrong.A).toBe('Lambda(서버 없이 코드 실행)보다 느려요.')
    expect(r.correct[0]).toBe('**Lambda**(서버 없이 코드 실행): 이유')
  })
})
