-- 도전 문제인지를 따로 적는 칸.
--
-- 처음에는 difficulty 에 4 를 넣고 "값이 있으면 도전" 으로 읽었는데 틀렸다.
-- difficulty 는 1~5 척도이고 이미 다른 주인이 있다 — /learning 의 "문제 하나 더"
-- 가 개념의 난이도(1~4)를 그대로 넣는다(app/learning/actions.ts). 그래서 학습
-- 화면에서 저장한 문제가 목록에서 도전 문제로 표시됐다.
--
-- 도전 문제는 척도 위의 한 값이 아니라 "어느 경로로 만들었나" 다. 척도에
-- 얹어 두면 나중에 보통 문제에 난이도를 매기는 순간 목록이 다시 어긋난다.
ALTER TABLE public.problems
  ADD COLUMN hard BOOLEAN NOT NULL DEFAULT FALSE;

-- 지금까지 만든 도전 문제를 표시한다. 도전 경로만 difficulty 에 4 를 넣었고
-- /learning 이 넣은 값은 1 이라 이 조건으로 정확히 갈린다.
UPDATE public.problems SET hard = TRUE WHERE difficulty = 4;

-- 그 4 는 척도로 잰 값이 아니라 표시용으로 넣었던 것이라 비운다.
-- 이제 difficulty 는 /learning 만 쓴다.
UPDATE public.problems SET difficulty = NULL WHERE hard = TRUE;
