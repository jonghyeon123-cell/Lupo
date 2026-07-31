-- Python 개념을 16개에서 22개로 늘린다. 초급~중급까지 덮는 것이 목표다.
--
-- 왜 늘리는가:
--   가장 큰 구멍은 표준 입출력이 없었다는 것이다. 문제 생성 프롬프트가
--   "배운 개념만 쓴다"를 강제하는데 print/input 이 개념에 없으면 앞쪽 개념을
--   배우는 동안 출력도 입력도 없는 프로그램만 낼 수 있다. 실행해도 화면에
--   아무것도 안 나오고 채점할 것도 없다.
--
-- 넣지 않은 것과 이유:
--   패키지 만들기 / 다중 파일 import - Piston 이 단일 파일만 실행해 실습 불가
--   디버거 사용법                    - 터미널에서 채점 대상이 될 수 없다
--   시간복잡도, 정렬/탐색 알고리즘     - 연습 문제로 끝나지 않는 개념이 생기거나
--                                     개념 하나에 다섯 알고리즘이 뭉친다
--   데코레이터                       - 가변 인자 → 클로저 → 데코레이터로 선행
--                                     사슬이 길어 순서 강제 커리큘럼에 비싸다
--
-- 순서 주의: stdio 를 1번에 둔다. 2번에 두면 첫 개념(변수와 자료형)의 연습
-- 문제가 여전히 출력을 못 해 실행해도 무음으로 끝난다. print("Hello") 는
-- 선행 개념이 하나도 없어 맨 앞에 올 수 있다.
-- C 는 printf 에 형식 지정자가 붙어 자료형을 먼저 알아야 하므로 3번이 맞다.
-- 이 비대칭은 의도한 것이다.

-- ---------------------------------------------------------------------------
-- 1. 기존 16개를 새 자리로 옮긴다.
-- (language_code, sort_order) 인덱스는 UNIQUE 가 아니라서 옮기는 중에 값이
-- 겹쳐도 문제되지 않는다.
-- ---------------------------------------------------------------------------
UPDATE public.concepts AS c
   SET sort_order = v.ord
  FROM (VALUES
    ('variables',       2),
    ('operators',       3),
    ('conditionals',    4),
    ('while-loop',      5),
    ('for-loop',        6),
    ('functions',       8),
    ('lists',          10),
    ('strings',        11),
    ('dicts',          12),
    ('tuples-sets',    13),
    ('comprehension',  14),
    ('sorting-lambda', 15),
    ('exceptions',     16),
    ('file-io',        18),
    ('recursion',      20),
    ('classes',        21)
  ) AS v(slug, ord)
 WHERE c.language_code = 'python'
   AND c.slug = v.slug;

-- ---------------------------------------------------------------------------
-- 2. 빈 자리에 새 개념 6개를 넣는다.
-- ON CONFLICT 는 씨앗 데이터와 같은 이유로 둔다 — 다시 돌려도 중복되지 않는다.
-- ---------------------------------------------------------------------------
INSERT INTO public.concepts (language_code, slug, name_ko, name_en, category, difficulty, sort_order) VALUES
  -- 없으면 앞쪽 개념의 연습 문제가 실행되어도 화면이 비어 있다.
  ('python', 'stdio',          '입력과 출력',      'Input and output',       '기초',     1,  1),
  -- 반복문 문제의 절반이 이걸 쓴다. pass 는 흐름 제어가 아니라 자리표라 넣지 않았다.
  ('python', 'break-continue', 'break 와 continue', 'Break and continue',    '제어',     2,  7),
  -- 함수 안에서 전역 변수를 고치려다 UnboundLocalError 를 보는 게 최고의 교재다.
  ('python', 'scope',          '변수 스코프',      'Variable scope',         '구조',     2,  9),
  -- "모듈과 패키지"가 아니라 "표준 라이브러리 사용"이다. 자기 모듈을 만들어
  -- import 하는 것은 단일 파일 실행 환경에서 실습할 수 없다.
  ('python', 'stdlib',         '표준 라이브러리 사용', 'Standard library',    '구조',     3, 17),
  ('python', 'with-statement', 'with 문',          'With statement',         '입출력',   3, 19),
  ('python', 'inheritance',    '상속과 다형성',     'Inheritance',            '구조',     4, 22)
ON CONFLICT (language_code, slug) DO NOTHING;
