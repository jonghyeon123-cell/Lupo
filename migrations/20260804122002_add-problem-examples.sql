-- 문제에 딸린 입출력 예제.
--
-- 모양: [{ "input": "...", "output": "...", "explanation": "..." }]
-- 값은 정답 코드를 실제로 실행해 얻은 것만 넣는다. 실행으로 확인하지 못하면
-- 이 칸은 NULL 로 남고 화면에서는 예제 없이 문제만 보인다.
--
-- 별도 테이블을 두지 않는 이유: 예제는 문제에 딸려서만 읽히고 예제 하나를
-- 따로 조회할 일이 없다. 컬럼으로 두면 problems 의 RLS 정책, GRANT, 소유자
-- 가드가 그대로 덮으므로 새로 쓸 정책이 없다. (learning_messages.payload 가
-- 같은 이유로 JSONB 다.)
--
-- 정답 코드는 problems.solution_code 가 이미 있어 손댈 것이 없다.
--
-- 검색 대상이 아니라 인덱스는 두지 않는다.
ALTER TABLE public.problems
  ADD COLUMN examples JSONB,
  -- 배열이 아닌 값이 들어가면 읽는 쪽이 조용히 깨진다. 모양은 여기서 막는다.
  ADD CONSTRAINT problems_examples_is_array
    CHECK (examples IS NULL OR jsonb_typeof(examples) = 'array');
