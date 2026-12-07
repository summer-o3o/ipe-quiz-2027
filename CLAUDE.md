# ipe-quiz-2027 — 정처기 필기 2027 공개판 (직접 만든 모의고사)

## 원칙
- **공개 저장소.** 문제와 해설은 모두 직접 만든다. 기출문제집(시나공 등)·다른 사이트(comcbt 등)의 문제 글·보기·해설을 옮기지 않는다. 기출판은 별도 비공개 저장소(`ipe-quiz`)에 있고, 그쪽 데이터(`tools/authored`, `tools/raw`, 문제 그림)를 이 저장소에 가져오지 않는다.
- 2027.1.1~2029.12.31 출제기준: 4과목 × 20문항, 과목·주요항목은 `src/data/topics.ts`의 `TOPICS`(범위 밖 `x-` 유형은 쓰지 않음).

## 구조
- Vite + React + TypeScript + Tailwind CSS v4, 해시 라우터, zustand(+localStorage), motion, vite-plugin-pwa.
- 문제 원본: `tools/sets/<세트>.json` — `_set: { id: "m1", year: 2027, round: "1" }` + 문제 번호별 `stem`·`choices`·`answer` + 분류·해설(`subject`·`topic`·`correct`·`wrong`·`key`·`marks`·`themes`·`steps`·`vars`·`body`/`bodyKind`). 세트 하나 = 모의고사 80문항, 과목 순서대로 1~80번. 문제 id는 `m1-23`.
- `tools/build-data.ts`(`loadSets`) → `public/data/questions.json` (zod 검사). `tools/check-data.ts`: "문제 없음"이 나와야 함.
- 작성 순서: 세트 파일 작성 → `npm run data && npx tsx tools/gloss-fill.ts && npm run data && npm run check:data` → `npm run verify`.

## 해설 규칙 (check-data가 오류로 막음)
- 쉬운 한국어, 짧은 문장, "~요"체 ("니다" 금지). 정답·오답 줄 모두 `**용어**(쉬운 뜻): 이유`, 오답 이유는 모든 오답 보기에.
- 형광펜 `marks`: stem은 문제 글·박스, 1~4는 보기 글에서 글자 그대로. 보기마다 1개 이상. 해설의 따옴표 인용은 형광펜 키워드만.
- 🔑 `key`: `'키워드' 나오면 → 답` (키워드는 marks 중 하나).
- 코드 문제(`themes`에 code)는 `vars` 변수표, 계산 문제(calc)는 `steps` 필수.
- 영어 약어는 처음 나올 때 풀어 쓴다: `tools/glossary.json` 또는 바로 뒤 괄호. 굵은 글씨 안에 용어집 용어가 두 개 이상 있으면 뜻이 " / "로 겹쳐 붙으니 굵은 말은 짧게.

## 배포
- GitHub Pages: main에 push하면 `.github/workflows/pages.yml`이 데이터 검사·빌드·배포 → https://summer-o3o.github.io/ipe-quiz-2027/
- 원격 저장소: https://github.com/summer-o3o/ipe-quiz-2027 (public)
