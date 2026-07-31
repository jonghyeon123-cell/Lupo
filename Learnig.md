# /learning 인수인계

`/learning`(언어 학습) 기능의 설계 결정·파일 지도·검증 상태·남은 일. 프로젝트 전체 규칙은 `CLAUDE.md` 에 있고 여기서 반복하지 않는다.

마지막 커밋: `87d9751 commit6.4`. 1~6단계 구현 완료(6.4 는 폐기 판정).

---

## 1. 무엇인가

개념을 순서대로 배우는 AI 튜터 대화 화면. 왼쪽 사이드바가 개념 목록이자 진행률이고, 오른쪽이 대화다. 튜터가 설명하고, 연습 문제를 대화 안에 끼워 주고, 채점하고, 원하면 학습 기록으로 저장한다.

**한 페이지에서 두 공급자를 쓴다.** 튜터 대화는 OpenAI(`LEARNING_API_KEY`, `gpt-5.6-luna`, effort medium), 문제 생성은 DeepSeek(`GENERATING_API_KEY`), 채점은 DeepSeek(`GRADING_API_KEY`). `app/lib/model.ts` 의 `Provider` 가 baseURL·모델·키·파라미터를 한 덩어리로 묶어 나른다.

---

## 2. 확정된 설계 규칙

바꾸려면 근거가 필요한 것들. 대부분 사용자와 합의한 결과다.

**순서 강제**

- 열 수 있는 개념 = 체크 안 된 것 중 **맨 앞 하나** + 이미 끝낸 개념 전부(복습)
- 잠금·순서·진행률은 `status='learned'` **만** 본다. `learning` 은 자물쇠를 건드리지 않는다 (`/generate` 에서 문제만 만들어 본 개념이 `learning` 이 된다)
- 이 규칙은 `curriculum.ts` 의 `buildCurriculum` 한 곳에만 있다. 페이지·라우트 핸들러·서버 액션 전부 `access.ts` 를 거쳐 같은 함수를 쓴다

**상태는 위로만 올라간다**

- 복습해도 상태를 내리지 않고 `learned_at` 을 다시 찍지 않는다
- `/generate` 의 upsert 에 `ignoreDuplicates: true` 가 **핵심**이다. 없으면 이미 `learned` 인 개념을 체크해 문제를 만들 때 `learning` 으로 덮어써서 사이드바 색이 풀리고 진행률이 떨어진다
- 반대로 시작 질문(`completeOnboarding`)은 `ignoreDuplicates` 를 **쓰지 않는다** — `learning` 을 `learned` 로 올려야 한다

**시작 질문**

- 언어마다 한 번만 묻는다. `users.onboarded_languages` 배열이 근거다. 이 줄이 없으면 "아는 게 없다고 답한 사람"과 "아직 안 물어본 사람"이 구분되지 않아 들어올 때마다 다시 묻는다
- 여기서 고른 개념은 `learned` 로 찍고 가르치지 않는다. 진행률은 체크한 개수부터 시작한다(21개 중 10개 체크 → 10/21)

**개념 완료**

- 튜터가 `[[LESSON_END]]` 를 보내면 화면에 버튼이 뜨고, **사용자가 눌러야** `learned` 가 된다. 저절로 넘어가지 않는다
- 복습 대화에서는 끝맺기 지시를 프롬프트에 넣지 않아 표식이 오지 않고 버튼도 안 뜬다

**연습 문제**

- 개념당 기본 한 개. 더 원하면 "문제 하나 더"
- 상자는 **접힌 것이 기본**. 예외는 이번 방문에 방금 만든 문제 하나
- 학습 기록 저장은 **사용자가 고른다**. 자동 저장하면 기록이 쓰레기통이 된다

**한국어만.** 영어판은 사이트 전체 번역 체계가 생길 때 같이 한다.

---

## 3. 파일 지도

### app/learning

| 파일 | 역할 |
|---|---|
| `page.tsx` | 서버 컴포넌트. `?lang=` `?concept=` 검증, 시작 질문 게이트, 사이드바 + 대화 배치 |
| `curriculum.ts` | **잠금 규칙의 유일한 출처.** `buildCurriculum(개념순서, learnedIds)` |
| `access.ts` | 개념 조회 + 잠금 확인을 한 곳으로. `loadConceptAccess`, `usableConceptNames`, `overRateLimit`, `MAX_PER_MINUTE` |
| `actions.ts` | 서버 액션 4개: `completeOnboarding` / `completeConcept` / `createExercise` / `gradeExercise` / `saveProblem` |
| `prompt.ts` | `tutorSystemPrompt`, `OPENING_TURN`. 설명 골격(왜→어떻게→예→연습), 깊이는 `difficulty` 로 조절 |
| `marker.ts` | `[[EXERCISE]]` `[[LESSON_END]]` 와 `stripMarkers` |
| `exercise.ts` | `Exercise` / `LearningPayload` / `readPayload` / `groupByProblem` |
| `chat-view.tsx` | 클라이언트. 스트리밍 수신, 말풍선, 상자 배치, 완료 버튼 |
| `exercise-box.tsx` | 대화 속 문제 상자. `/solve` 의 `CodeEditor` + `MockTest` 재사용, 채점, 저장 |
| `concept-sidebar.tsx` | 개념 목록 + 진행률. 서버 컴포넌트 |
| `onboarding-ask.tsx` | 시작 질문 폼 |
| `language-picker.tsx` | 언어 드롭다운 |

### 그 밖

| 파일 | 역할 |
|---|---|
| `app/api/learning/chat/route.ts` | 튜터 대화. **서버 액션이 아니라 라우트 핸들러인 이유는 글자를 흘려보내야 하기 때문** |
| `app/lib/grade.ts` | 채점 프롬프트. `/solve` 와 `/learning` 이 공유 |
| `app/lib/model.ts` | `Provider`, `askModel`, `streamModel`, `toModelError` |
| `app/lib/insforge/admin.ts` | 관리자 키 클라이언트. **`concepts.description_ko` 쓰기 하나에만 쓴다** |

---

## 4. 데이터 모양

`learning_messages` 는 **append-only** 다. `authenticated` 에게 UPDATE/DELETE **권한 자체가 없다**. 그래서 무엇이든 고치는 대신 새 줄로 쌓는다.

연습 문제 하나가 최대 네 줄이 된다.

| role | payload | 언제 |
|---|---|---|
| tutor | `{ problem }` | 문제 생성 |
| user | `{ code, problemMessageId }` | 채점 요청 |
| tutor | `{ grade, problemMessageId }` | 채점 결과 |
| tutor | `{ savedProblemId, problemMessageId }` | 학습 기록 저장 |

`problemMessageId` 가 있는 줄은 **말풍선으로 그리지 않고** 그 문제 상자 안으로 접어 넣는다. 묶는 것은 `groupByProblem` 이고 나중 줄이 앞 줄을 덮으므로 마지막 코드·마지막 채점 결과가 남는다. `content` 는 비운다 — 대화 이력에도 섞이지 않는다.

`{ complete: true }` 는 끝맺기 표식이 왔다는 기록. 새로고침해도 완료 버튼이 다시 뜨는 근거다.

---

## 5. 마이그레이션과 개념 카탈로그

적용 방식: `npx @insforge/cli db migrations new <name>` → SQL 작성 → `db migrations up --all`. **`BEGIN`/`COMMIT` 을 쓰지 않는다** — 백엔드가 각 마이그레이션을 자기 트랜잭션으로 감싼다.

| 파일 | 내용 |
|---|---|
| `20260731092231_create-learning-chat.sql` | `learning_messages`, `users.onboarded_languages`, 기존 `learned` → `learning` 일회성 정리 |
| `20260731100822_add-python-concepts.sql` | 파이썬 개념 추가 |
| `20260731101728_drop-python-recursion.sql` | 재귀 제거 |
| `20260731103323_revise-c-concepts.sql` | C 개편. `loops` → `while-loop` **이름만 바꿔** FK 유지, `for-loop` 신규 |
| `20260731104216_revise-verilog-concepts.sql` | Verilog 개편. `testbench` 를 14 → **7** 로, 난이도 4 → 2 |

현재: python 21, c 22, verilog 18 (`sort_order` 1..N 연속). python 1번은 `stdio`, c 1번은 `printf-scanf`.

**개념 자격 기준: 단일 파일로 실행되는가.** Piston 이 파일 하나만 받는다(`main`). 그래서 C 의 다중 파일·헤더 분리·`extern`, 파이썬 패키지는 개념에서 뺐다. Verilog 는 `testbench` 를 7번으로 끌어올렸다 — 그 전에는 개념 1~13 이 iverilog+vvp 에서 **출력을 한 글자도 못 냈다**.

`createExercise` 는 학습자가 `testbench` 를 아직 안 배웠으면 문제 쪽에서 벤치를 완성해 준다. 별도 분기가 아니라 "배운 개념만 쓴다" 규칙에서 그대로 나온다.

---

## 6. 알아 둘 함정

읽어도 안 보이는 것들. 다시 밟기 쉽다.

**`covered` — 말풍선 겹침** (`chat-view.tsx`)
`bubbles = [...messages, ...added]` 인데 성공 후 `router.refresh()` 를 부른다. 저장된 줄이 도착하면 같은 답이 두 벌이 된다. `baseCount` ref 에 스트림 시작 시점의 목록 길이를 찍고, 그 뒤로 늘었으면 DB 쪽만 그린다. 다음 요청 때 `added` 를 비운다.

**모듈 수준 `opened` Set** (`chat-view.tsx`)
첫 설명 중복 방지를 `useRef` 로 하면 안 된다. 인스턴스마다 새로 만들어져 개발 모드의 마운트→언마운트→재마운트를 못 막는다. 실제로 설명이 두 번 생성된 적이 있다(모델 두 번 호출 + 같은 설명 두 개 저장). 서버의 409 검사도 못 잡는다 — 첫 요청이 아직 스트리밍 중이면 두 번째가 볼 때도 대화가 비어 있다.

**표식은 받을 때가 아니라 그릴 때 걷어낸다**
늘 "지금까지 모인 글 전체"를 보고 자르므로 조각 경계에 걸쳐 와도 새 나가지 않는다. 조각별로 처리하면 버퍼 로직이 필요해진다.

**표식 검사는 상태가 아니라 `fullRef`**
`setAdded` 는 다음 렌더까지 반영되지 않아, 스트림이 끝난 직후 상태를 읽으면 마지막 조각이 빠진다.

**개념을 바꿀 때 상태를 효과로 비우지 않는다**
`key={selected.id}` 로 컴포넌트를 새로 만든다. 효과 안 `setState` 는 `react-hooks/set-state-in-effect` 에 걸린다.

**`difficulty` 는 표시용이 아니다**
`prompt.ts` 의 `depth` 가 이 값으로 튜터 설명 깊이를 정한다. 화면을 위해 값을 고치면 실제 수업 내용이 바뀐다.

**사이드바를 `category` / `difficulty` 로 묶지 않는다**
둘 다 `sort_order` 상 연속이 아니다(python 은 구조가 세 번, C 는 입출력이 세 번). 흩어짐은 실수가 아니라 커리큘럼 설계다 — 능력이 생길 때마다 같은 영역으로 되돌아온다. 6.4 폐기 사유.

**스트림 중간 실패는 상태 코드로 알릴 수 없다**
첫 바이트가 나가면 상태가 고정된다. 그래서 오류를 글로 흘려보내 화면에 남긴다. 끊긴 자리까지는 서버가 `finally` 에서 저장한다.

**대화 칸에 `aria-live` 를 두지 않는다**
전체를 live 영역으로 만들면 (1) 글자 조각이 계속 읽히고 (2) 상자를 펴는 것까지 읽히고 (3) 안쪽 채점 결과가 live 안의 live 가 되어 두 번 읽힌다. 상태만 알리는 `sr-only` 칸이 따로 있다.

---

## 7. 검증 상태

| 항목 | 상태 |
|---|---|
| 1~6단계 화면 동작 전부 | 사용자 확인 완료 |
| 분당 제한 20 (대화/문제 만들기/채점 공유, 1분 뒤 해제) | 확인 완료 — `MAX_PER_MINUTE` 을 2 로 내려 검사 후 되돌림 |
| RLS 정책·권한 | 정적 확인 완료. `public` 표 10개 RLS 켜짐, 전부 `user_id = auth.uid()`, `learning_messages` 는 UPDATE/DELETE 권한 없음, `concepts` 는 SELECT 만 |
| 잠긴 개념 대비 | 계산 후 수정. `opacity-55` 가 라이트에서 2.54:1 이었다 → 제거, 지금 7.18:1 / 9.00:1 |
| 주소로 잠긴 개념 밀어넣기 | 차단 확인(403/404/400) |
| **계정 간 격리** | **미검증.** 계정이 1개다. `learning_messages.user_id` 가 `auth.users(id)` 를 참조해 가짜 UUID 로는 위조 행조차 못 만든다 |
| 보조기기 실제 낭독 | 미검증(내레이터 필요) |

검사 방법: `npx tsc --noEmit`, `npx eslint app`, `curl.exe -s -o /dev/null -w "%{http_code}" http://localhost:3000/learning`(307 = 로그인 리다이렉트, 정상). 순수 함수는 Node 24 가 TS 를 그대로 실행하므로 `node check.ts` 로 assert 검사를 붙였다(`groupByProblem`, `stripMarkers`).

**로그인이 필요한 확인은 전부 사용자 몫이다.** 비밀번호 입력과 계정 생성은 할 수 없다.

---

## 8. 다음에 할 일

**추천 — `/record` 개념 체크리스트**
`app/record/page.tsx` 에 "준비 중입니다" 로 비어 있는 유일한 화면. `/learning` 이 만든 `user_concepts` 데이터가 이미 다 있어 붙이기만 하면 된다.

**결정 필요**

- 좁은 화면에서 대화 칸이 화면 높이를 갖지 않아 **입력창이 대화 맨 아래**에 있다. 대화가 길면 글을 쓰려고 끝까지 스크롤해야 한다. 고치려면 좁은 화면도 `100dvh` 에 맞추고 각 칸 안에서만 스크롤하게 바꿔야 하는데 모바일 주소창 때문에 까다롭다. 써 보고 불편한지 판단할 일
- 학습 쪽 조회는 `user_id` 조건 없이 **RLS 에만 의존**한다(`page.tsx`, `access.ts`, `overRateLimit`). `recent-problems.tsx` 는 `.eq("user_id", ...)` 를 명시한다. 방식이 갈려 있고, 정책 하나가 잘못되면 전 사용자에게 샌다. 명시 조건을 같이 걸면 다섯 곳 한 줄씩

**미룬 것**

| 항목 | 왜 미뤘나 |
|---|---|
| 프롬프트 캐싱 | OpenAI 는 자동 캐싱인데 접두사 1024 토큰 이상이어야 걸린다. 지금 시스템 프롬프트가 그만큼인지 **측정이 먼저** |
| 탭 두 개로 첫 설명 중복 | 마이그레이션 필요(`kind` 칼럼 + `UNIQUE (user_id, concept_id) WHERE kind='opening'`). 개념 하나에 한 번 있을 수 있는 일 |
| Verilog 테스트벤치 보호 | 코드창에 읽기 전용 구간이 없어 학생이 벤치를 지울 수 있다. CodeMirror 읽기 전용 범위는 만만치 않으니 안내 문구로 대신하는 편이 값이 좋다 |
| 영어판 | 사이트 전체 번역 체계가 없다. `/learning` 만 따로 할 일이 아니다 |
| 언어별 보류 개념 | python: 정렬/이터레이터/가변 인자/정규식/데코레이터/테스팅 · C: 함수 포인터/union/enum/typedef/const/비트 연산자 · verilog: 함수와 태스크/generate |

---

## 9. 작업 방식

단계마다 사용자가 확인하고 커밋한다. **"시작해"라고 하기 전에는 코드를 만들지 않는다.** 단계 시작 전에 쓸 스킬을 먼저 물어보는 흐름이 자리잡았다.

자주 쓴 스킬: `/anthropic-skills:ponytail`(상시), `/insforge-cli`(DB 조회·마이그레이션), `/security-review`(서버 액션 관문), `/accessibility`, `/react-patterns`, `/nextjs-app-router-patterns`, `/responsive-design`.

`ponytail:` 주석은 **의도적으로 자른 모서리**와 올릴 조건을 적어 둔 것이다. 지우지 말고 조건이 맞으면 올린다.
