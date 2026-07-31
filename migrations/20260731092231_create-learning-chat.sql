-- /learning (언어 학습) 을 위한 스키마.
--   1. learning_messages: 개념별 튜터 대화 보관
--   2. users.onboarded_languages: 언어마다 시작 질문을 이미 했는지 표시
--   3. user_concepts 옛 데이터 보정: 문제 생성이 찍은 learned 를 learning 으로 내림
-- BEGIN / COMMIT 은 넣지 않는다. 백엔드가 마이그레이션마다 트랜잭션으로 감싼다.

-- ---------------------------------------------------------------------------
-- learning_messages: 개념 하나가 곧 대화방 하나다.
-- (user_id, concept_id) 가 방을 가리키므로 대화방 테이블을 따로 두지 않는다.
--
-- 덧붙이기 전용이다. UPDATE / DELETE 를 열지 않은 이유:
-- 채팅은 한 번 한 말을 고치지 않는다. 연습 문제와 채점 결과도 같은 줄을 고치는
-- 대신 각각 새 줄로 쌓는다(문제 → 사용자 코드 → 채점 결과). 그래서 updated_at
-- 과 소유자 변경 차단 트리거도 필요 없다 — 고칠 수 없는 줄은 소유자도 안 바뀐다.
-- 나중에 대화 초기화 같은 기능이 필요해지면 그때 DELETE 를 연다.
-- ---------------------------------------------------------------------------
CREATE TABLE public.learning_messages (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  concept_id  UUID NOT NULL REFERENCES public.concepts(id) ON DELETE CASCADE,
  role        TEXT NOT NULL CHECK (role IN ('tutor', 'user')),
  -- 화면에 그리는 글. 연습 문제 줄처럼 글이 없는 경우가 있어 빈 문자열을 허용한다.
  content     TEXT NOT NULL DEFAULT '',
  -- 연습 문제 / 사용자 코드 / 채점 결과처럼 글이 아닌 것. 없으면 NULL.
  -- 한 줄에 담기는 양이 작아 JSONB 로 둔다. 목록 조회나 필터에 쓰지 않는다.
  payload     JSONB,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 대화를 열 때마다 (본인 + 개념) 으로 시각순 조회한다. 그 조회 하나에 맞춘 인덱스다.
-- user_id 는 RLS 정책이 매번 보는 칸이기도 하다.
CREATE INDEX idx_learning_messages_room
  ON public.learning_messages (user_id, concept_id, created_at);

-- ---------------------------------------------------------------------------
-- RLS: 본인 대화만 읽고 쓴다. 기존 사용자 테이블과 같은 규칙이다.
-- auth.uid() 를 서브쿼리로 감싸는 건 행마다 부르지 않게 하려는 것이다.
-- ---------------------------------------------------------------------------
ALTER TABLE public.learning_messages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "own learning_messages select" ON public.learning_messages
  FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));
CREATE POLICY "own learning_messages insert" ON public.learning_messages
  FOR INSERT TO authenticated WITH CHECK (user_id = (SELECT auth.uid()));

-- ---------------------------------------------------------------------------
-- 권한. 정책은 어떤 '행' 인지만 정하고, 어떤 '동작' 인지는 여기서 정한다.
-- InsForge 는 public 테이블에 기본으로 넓은 DML 권한을 준다. 덧붙이기 전용으로
-- 좁히려면 먼저 전부 회수하고 필요한 것만 다시 준다.
-- ---------------------------------------------------------------------------
REVOKE ALL ON public.learning_messages FROM anon, authenticated;
GRANT SELECT, INSERT ON public.learning_messages TO authenticated;

-- ---------------------------------------------------------------------------
-- users.onboarded_languages: 시작 질문을 이미 한 언어들.
--
-- 이 칸이 없으면 "아는 게 없다고 답한 사람" 과 "아직 안 물어본 사람" 을 구분할 수
-- 없다. 둘 다 체크가 0개이기 때문이다. 그러면 들어올 때마다 다시 묻게 된다.
-- users 는 이미 본인 행 UPDATE 가 열려 있어 정책을 새로 만들 필요가 없다.
-- ---------------------------------------------------------------------------
ALTER TABLE public.users
  ADD COLUMN onboarded_languages TEXT[] NOT NULL DEFAULT '{}';

-- ---------------------------------------------------------------------------
-- 옛 데이터 보정 (일회성)
--
-- /learning 이 생기기 전에는 문제 생성이 고른 개념을 learned 로 찍었다. 그런데
-- 문제를 만든 것만으로는 배운 게 아니다 — 풀지도 않았으니까. 이제 문제 생성은
-- learning 까지만 올리고 learned 는 /learning 만 올린다.
-- 옛 줄들을 같은 규칙으로 맞춘다. 안 그러면 개념이 전부 완료로 보여 학습을
-- 시작할 수 없다.
--
-- 문제 생성 페이지의 체크는 learning 과 learned 를 함께 읽으므로 그대로 남는다.
-- learned_at 은 배운 시각이니 함께 비운다.
-- ---------------------------------------------------------------------------
UPDATE public.user_concepts
   SET status = 'learning',
       learned_at = NULL
 WHERE status = 'learned';
