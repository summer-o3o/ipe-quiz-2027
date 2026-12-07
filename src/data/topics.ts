import type { Question, Theme } from './schema.ts'

/**
 * 2027.1.1~2029.12.31 정보처리기사 필기 출제기준: 4과목 × 20문항, 과목마다 주요항목(= 앱의 "유형").
 * 옛 기출은 문제마다 직접 읽고 새 과목·유형을 정한다 (tools/authored의 subject·topic).
 * 2027 범위에 없는 내용(현행 시스템 분석, 데이터 입출력 구현, 전자계산기구조 등)은 outOfScope + 'x-' 유형.
 */
export interface Subject {
  no: 1 | 2 | 3 | 4
  name: string
  short: string
}

export interface Topic {
  key: string
  /** 0 = 2027 범위 밖 전용 유형 */
  subject: 0 | 1 | 2 | 3 | 4
  name: string
  desc: string
}

export const SUBJECTS: Subject[] = [
  { no: 1, name: '소프트웨어 개발', short: '1과목' },
  { no: 2, name: '데이터베이스 구축', short: '2과목' },
  { no: 3, name: '프로그래밍 언어 활용', short: '3과목' },
  { no: 4, name: '정보시스템 구축관리', short: '4과목' },
]

export const TOPICS: Topic[] = [
  { key: 's1-req', subject: 1, name: '요구사항 확인', desc: '요구사항 분석 · UML · 모델링' },
  { key: 's1-ui', subject: 1, name: '화면 설계', desc: 'UI 요구사항 · UI 설계 원칙 · UI 도구' },
  { key: 's1-app', subject: 1, name: '애플리케이션 설계', desc: '아키텍처 · 객체지향 · 디자인 패턴 · 결합도·응집도' },
  { key: 's1-ifd', subject: 1, name: '인터페이스 설계', desc: '인터페이스 요구사항 · 미들웨어 · EAI·ESB' },
  { key: 's1-method', subject: 1, name: '소프트웨어개발 방법론 활용', desc: '개발 방법론 · 애자일 · 비용 산정(COCOMO)' },
  { key: 's1-integ', subject: 1, name: '통합 구현', desc: '모듈 구현 · 단위 모듈 · 형상 관리 · 클린 코드' },
  { key: 's1-pkg', subject: 1, name: '제품소프트웨어 패키징', desc: '패키징 · DRM · 매뉴얼 · 버전 관리' },
  { key: 's1-test', subject: 1, name: '애플리케이션 테스트 관리', desc: '테스트 기법 · 테스트 케이스 · 품질 · 복잡도' },
  { key: 's1-ifi', subject: 1, name: '인터페이스 구현', desc: '인터페이스 기능 구현 · 인터페이스 보안 · 검증 도구' },
  { key: 's2-sqla', subject: 2, name: 'SQL 응용', desc: 'DDL · DML · DCL · 트랜잭션 · 절차형 SQL' },
  { key: 's2-sqlu', subject: 2, name: 'SQL 활용', desc: '조인 · 서브쿼리 · 집계 · 뷰 · 인덱스 · 시스템 카탈로그' },
  { key: 's2-logical', subject: 2, name: '논리 데이터베이스 설계', desc: '관계 모델 · 관계대수 · 정규화 · E-R' },
  { key: 's2-physical', subject: 2, name: '물리 데이터베이스 설계', desc: '반정규화 · 파티션 · 분산 DB · 무결성 · 병행 제어' },
  { key: 's2-conv', subject: 2, name: '데이터 전환', desc: 'ETL · 데이터 검증 · 오류 처리' },
  { key: 's3-server', subject: 3, name: '서버프로그램 구현', desc: '개발 환경 · 공통 모듈 · 배치 프로그램' },
  { key: 's3-lang', subject: 3, name: '프로그래밍 언어 활용', desc: 'C · Java · Python · 자료구조 · 정렬 · 트리' },
  { key: 's3-basic', subject: 3, name: '응용 SW 기초 기술 활용', desc: '운영체제 · 메모리 · 스케줄링 · 네트워크 · IP' },
  { key: 's4-pm', subject: 4, name: 'IT프로젝트 정보시스템 구축관리', desc: '프로젝트 관리 · CPM · 신기술 · 네트워크 장비' },
  { key: 's4-secdev', subject: 4, name: '소프트웨어 개발 보안 구축', desc: '시큐어 코딩 · 암호 알고리즘 · 인증' },
  { key: 's4-sys', subject: 4, name: '시스템 보안 구축', desc: '서비스 공격 · 보안 솔루션 · 접근 통제' },
  { key: 'x-current', subject: 0, name: '현행 시스템 분석', desc: '2027 출제기준에서 빠짐' },
  { key: 'x-dataio', subject: 0, name: '데이터 입출력 구현', desc: '데이터 조작 프로시저 작성·최적화, 2027 출제기준에서 빠짐' },
  { key: 'x-hw', subject: 0, name: '전자계산기구조', desc: '옛 시험 과목, 2027 범위 없음' },
  { key: 'x-other', subject: 0, name: '그 밖의 범위 밖 내용', desc: '2027 출제기준에 없는 옛 내용' },
]

export const THEME_INFO: Record<Theme, { name: string; desc: string; collection: string }> = {
  calc: { name: '계산', desc: 'COCOMO · 페이지 교체 · 스케줄링 · 서브넷 · 정규화', collection: '필수계산 41문제' },
  code: { name: '코드', desc: 'C · Java · Python · SQL 실행 결과', collection: '필수코드 57문제' },
  wrong: { name: '잘못된 문장 찾기', desc: '옳지 않은 것 · 틀린 것 고르기', collection: '잘못된문장찾기 197문제' },
  keyword: { name: '키워드', desc: '설명을 읽고 용어 고르기', collection: '키워드찾기 259문제' },
  order: { name: '종류·순서', desc: '종류가 아닌 것 · 순서대로 나열', collection: '종류순서 114문제' },
}

export function topicByKey(key: string | null | undefined): Topic | undefined {
  return TOPICS.find((t) => t.key === key)
}

export function subjectByNo(no: number | null | undefined): Subject | undefined {
  return SUBJECTS.find((s) => s.no === no)
}

export function topicsOfSubject(no: number): Topic[] {
  return TOPICS.filter((t) => t.subject === no)
}

/** 과목 표시 이름 ("1과목 소프트웨어 개발" / 범위 밖) */
export function subjectLabel(no: number): string {
  const s = subjectByNo(no)
  return s ? `${s.short} ${s.name}` : '2027 범위 밖'
}

/** 화면에 보일 출처 ("2026년 2회 17번" / "필수계산 41문제 12번") */
export function sourceLabel(q: Pick<Question, 'exam' | 'collection'>): string {
  if (q.exam) return /^m\d+$/.test(q.exam.id) ? `모의고사 ${q.exam.round}회 ${q.exam.no}번` : `${q.exam.year}년 ${q.exam.round}회 ${q.exam.no}번`
  return q.collection ?? ''
}

/** 보기 번호 표시 */
export function circ(label: string): string {
  return '①②③④'[Number(label) - 1] ?? label
}

/** 출제기준 범위 안 문제만 (설정에서 범위 밖 보기를 켜면 모두) */
export function visible(q: Pick<Question, 'outOfScope'>, showOut: boolean): boolean {
  return showOut || !q.outOfScope
}
