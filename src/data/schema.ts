import { z } from 'zod'

/** 보기 하나. label은 '1'~'4' (화면에는 ①~④) */
export const ChoiceSchema = z.object({
  label: z.string().regex(/^[1-4]$/),
  text: z.string(),
  /** 보기가 코드·여러 줄 출력일 때 (고정폭으로 보임) */
  code: z.string().optional(),
  image: z.string().optional(),
})

export const QImageSchema = z.object({
  src: z.string(),
  w: z.number().int().positive(),
  h: z.number().int().positive(),
})

/** 코드 문제 변수표: 줄마다 변수 값 변화 */
export const VarTableSchema = z.object({
  title: z.string().optional(),
  cols: z.array(z.string()).min(2),
  rows: z.array(z.array(z.string())).min(1),
})

/** 해설: 정답 이유 1~4줄 + 오답마다 한 줄 (모두 "**용어**(쉬운 뜻): 이유") */
export const ExplanationSchema = z.object({
  correct: z.array(z.string().min(4)).min(1).max(4),
  wrong: z.record(z.string().regex(/^[1-4]$/), z.string().min(4)),
  /** 계산 문제 단계별 풀이 */
  steps: z.array(z.string().min(2)).optional(),
  /** 코드 문제 변수표 */
  vars: VarTableSchema.optional(),
  notes: z.array(z.string()),
})

/** 키워드 형광펜: 문제 글(stem·body)과 보기 글에서 글자 그대로. line은 🔑 "'키워드' 나오면 → 답" */
export const KeysSchema = z.object({
  line: z.string().min(4),
  stem: z.array(z.string().min(1)),
  choices: z.record(z.string().regex(/^[1-4]$/), z.array(z.string().min(1))),
  none: z.record(z.string(), z.string().min(6)).optional(),
})

export const ExamRefSchema = z.object({
  /** 회차 id (예: "2026-2", 2020년 1·2회 통합은 "2020-12") */
  id: z.string(),
  year: z.number().int(),
  /** 화면에 보일 회차 이름 (예: "2", "1·2") */
  round: z.string(),
  /** 그 회차의 원래 문제 번호 */
  no: z.number().int().positive(),
})

export const THEMES = ['calc', 'code', 'wrong', 'keyword', 'order'] as const
export type Theme = (typeof THEMES)[number]

export const QuestionSchema = z.object({
  /** 저장 기록의 키. 회차 문제는 "2026-2-17", 주제별 모음에만 있는 문제는 "c1-5". 분류를 고쳐도 바뀌지 않는다. */
  id: z.string().regex(/^(\d{4}-\d{1,2}-\d{1,3}|c[1-5]-\d{1,3}|m\d{1,3}-\d{1,3})$/),
  /** 회차 문제의 출처 (주제별 모음에만 있는 문제는 없음) */
  exam: ExamRefSchema.optional(),
  /** 주제별 모음 출처 (예: "필수계산 41문제 12번") */
  collection: z.string().optional(),
  /** 원래 시험 과목 번호·이름 (예: 1, "소프트웨어 설계") */
  oldSubjectNo: z.number().int().min(0).max(5).optional(),
  oldSubject: z.string().optional(),
  /** 2027 출제기준 과목 1~4 (범위 밖이고 맞는 과목이 없으면 0) */
  subject: z.number().int().min(0).max(4),
  /** 2027 출제기준 주요항목 key (src/data/topics.ts) */
  topic: z.string(),
  /** 2027 출제기준 범위 밖 (기본으로 숨김) */
  outOfScope: z.boolean(),
  outReason: z.string().optional(),
  stem: z.string().min(4),
  /** 박스 글·코드 (줄바꿈 그대로) */
  body: z.string().optional(),
  bodyKind: z.enum(['code', 'box']).optional(),
  choices: z.array(ChoiceSchema).length(4),
  images: z.array(QImageSchema),
  /** 골라야 하는 보기 수 (언제나 1) */
  pick: z.literal(1),
  answer: z.array(z.string().regex(/^[1-4]$/)).length(1),
  /** PDF 정답표의 정답 */
  pdfAnswer: z.array(z.string().regex(/^[1-4]$/)),
  mismatch: z.object({ pdfAnswer: z.array(z.string()), reason: z.string().min(4) }).optional(),
  ambiguous: z.string().optional(),
  explanation: ExplanationSchema,
  keys: KeysSchema,
  /** PDF 원본 해설 (있을 때만) */
  pdfExplanation: z.array(z.string()),
  /** 주제별 풀기 묶음 */
  themes: z.array(z.enum(THEMES)),
  /** 같은 문제가 나온 회차 id들 (자기 회차 포함, 오래된 순) */
  seenIn: z.array(z.string()),
  /** 같은 문제 묶음 id들 (자기 포함) */
  dupIds: z.array(z.string()),
  flags: z.object({
    /** 분류(과목·유형)에 확신이 없을 때 이유 */
    uncertain: z.string().optional(),
  }),
})

export const ExamInfoSchema = z.object({
  id: z.string(),
  year: z.number().int(),
  round: z.string(),
  /** 원래 문제 수 */
  total: z.number().int(),
  /** 데이터에 들어간 문제 수 */
  ready: z.number().int(),
  /** 원래 과목 목록 (번호 순) */
  subjects: z.array(z.object({ no: z.number().int(), name: z.string() })),
})

export const QuestionBankSchema = z.object({
  version: z.string(),
  generatedAt: z.string(),
  exams: z.array(ExamInfoSchema),
  questions: z.array(QuestionSchema),
})

export type Choice = z.infer<typeof ChoiceSchema>
export type QImage = z.infer<typeof QImageSchema>
export type Explanation = z.infer<typeof ExplanationSchema>
export type Keys = z.infer<typeof KeysSchema>
export type Question = z.infer<typeof QuestionSchema>
export type ExamInfo = z.infer<typeof ExamInfoSchema>
export type QuestionBank = z.infer<typeof QuestionBankSchema>
