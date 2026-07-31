-- Python 에서 재귀를 뺀다. 22개 → 21개.
--
-- 이유: 이 커리큘럼의 목표는 언어 학습(초급~중급)이고 알고리즘 영역까지는
-- 다루지 않기로 정했다. 재귀는 Python 의 '알고리즘' 카테고리에 있던 유일한
-- 개념이라, 빠지면 그 카테고리 자체가 사라진다.
--
-- 딸려 나가는 것 (concepts 를 참조하는 FK 가 모두 ON DELETE CASCADE):
--   problem_concepts 6건 - 이 개념으로 만든 문제들이 재귀 태그를 잃는다.
--                          문제 자체는 problems 에 남는다. /solve/[id] 의
--                          "쓰인 개념" 목록에서만 재귀가 빠진다.
--   user_concepts    1건 - 문제 생성이 찍은 learning 줄. 버려도 무해하다.
--   learning_messages 0건, analysis_concepts 0건
--
-- C 에도 같은 개념이 남아 있다(c/recursion, 14번). C 개념 정리는 따로 하므로
-- 여기서는 손대지 않는다.

DELETE FROM public.concepts
 WHERE language_code = 'python'
   AND slug = 'recursion';

-- 20번이 비었으므로 뒤 두 개를 당겨 1..21 을 연속으로 유지한다.
-- buildCurriculum 은 조회 순서만 쓰므로 빈틈이 있어도 동작은 하지만, 번호가
-- 연속이어야 다음에 순서를 손볼 때 헷갈리지 않는다.
UPDATE public.concepts AS c
   SET sort_order = v.ord
  FROM (VALUES
    ('classes',     20),
    ('inheritance', 21)
  ) AS v(slug, ord)
 WHERE c.language_code = 'python'
   AND c.slug = v.slug;
