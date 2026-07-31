-- C 개념을 14개에서 22개로 개편한다. 목표는 초급~중급이고 Python(21개)과
-- 같은 기준으로 골랐다: 단일 파일로 실습·채점이 되는가, 선행 사슬이 짧은가.
--
-- 하는 일
--   1. recursion 삭제 - 알고리즘 영역은 이번 범위가 아니다 (Python 과 일관)
--   2. loops 를 while-loop 로 개편하고 for-loop 를 새로 만든다
--   3. printf-scanf 를 1번으로 올린다
--   4. 기존 11개를 새 자리로 옮긴다
--   5. 새 개념 9개를 넣는다
--
-- printf-scanf 를 1번에 두는 이유:
--   printf("Hello\n") 은 형식 지정자도 자료형도 필요 없다. 형식 지정자는
--   변수를 출력할 때 필요하다. 3번에 두면 변수와 연산자를 배우는 동안 출력을
--   못 해 연습 문제를 실행해도 화면이 빈다. C 의 첫 수업은 어차피 "C 프로그램의
--   모양"(#include, main, return, printf)이어야 한다.
--   scanf 는 %d 와 변수가 필요해 1번 세션에서 가볍게만 짚고 변수와 자료형(2번)
--   에서 이어간다. Python 의 stdio 를 1번에 둔 것과 같은 판단이다.
--
-- for 와 while 을 나누는 이유:
--   C 의 for 가 while 의 문법 설탕이라는 건 이미 아는 사람의 관점이다. 초보자
--   에게 for(init; cond; inc) 의 세 칸은 새 문법이고, do-while 까지 한 세션에
--   넣으면 세 문법이 한 회분에 뭉친다. Python 이 나눠 있어 사이드바에서 두
--   언어가 다르게 보이는 문제도 있다. do-while 은 조건 주도라 while 쪽에 붙였다.
--
-- 넣지 않은 것과 이유:
--   헤더 파일 / 다중 파일 컴파일 - Piston 이 단일 파일만 컴파일한다
--                                  (app/lib/piston.ts 의 fileName.c = "main").
--                                  연습 문제를 낼 수도 채점할 수도 없다.
--   연결 리스트 / 스택 / 큐      - 개념 셋 분량이고 알고리즘 영역이다.
--                                  recursion 을 뺀 방침과 어긋난다.
--   함수 포인터                  - 포인터 → 포인터 산술 → 함수 포인터로 선행
--                                  사슬이 길다. Python 의 데코레이터와 같은 자리.
--   union / enum / typedef       - 각각은 얇다. 나중에 하나로 묶어 구조체 뒤에.
--   const, 비트 연산자           - 형변환 / 연산자에 흡수 가능.
--   스택·힙과 메모리 누수         - 동적 메모리 할당에 흡수한다. malloc 을 배우며
--                                  free 를 안 하면 어떻게 되는지가 곧 누수다.

-- ---------------------------------------------------------------------------
-- 1. 재귀 삭제
-- concepts 를 참조하는 FK 는 모두 ON DELETE CASCADE 다. problem_concepts 1건과
-- user_concepts 1건이 함께 지워진다. 그 문제로 만든 problems 행은 남고, 쓰인
-- 개념 목록에서만 재귀가 빠진다.
-- ---------------------------------------------------------------------------
DELETE FROM public.concepts
 WHERE language_code = 'c'
   AND slug = 'recursion';

-- ---------------------------------------------------------------------------
-- 2. loops -> while-loop 개편
-- 지우고 새로 만들지 않는 이유: 지우면 problem_concepts 2건이 CASCADE 로 날아
-- 간다. id 를 유지하면 링크가 살아남는다. 대가로 그 문제 2개는 "반복문" 이던
-- 태그가 "while 과 do-while" 로 표시된다. 링크를 잃는 것보다 낫다.
-- ---------------------------------------------------------------------------
UPDATE public.concepts
   SET slug = 'while-loop',
       name_ko = 'while 과 do-while',
       name_en = 'While and do-while'
 WHERE language_code = 'c'
   AND slug = 'loops';

-- ---------------------------------------------------------------------------
-- 3~4. 기존 12개를 새 자리로 옮긴다 (while-loop 포함).
-- (language_code, sort_order) 인덱스는 UNIQUE 가 아니라서 옮기는 중에 값이
-- 겹쳐도 문제되지 않는다.
-- ---------------------------------------------------------------------------
UPDATE public.concepts AS c
   SET sort_order = v.ord
  FROM (VALUES
    ('printf-scanf',    1),
    ('variables',       2),
    ('operators',       3),
    ('conditionals',    5),
    ('while-loop',      7),
    ('functions',      10),
    ('arrays',         13),
    ('strings',        14),
    ('multi-arrays',   17),
    ('structs',        18),
    ('pointers',       19),
    ('dynamic-memory', 21),
    ('file-io',        22)
  ) AS v(slug, ord)
 WHERE c.language_code = 'c'
   AND c.slug = v.slug;

-- ---------------------------------------------------------------------------
-- 5. 새 개념 9개
-- ---------------------------------------------------------------------------
INSERT INTO public.concepts (language_code, slug, name_ko, name_en, category, difficulty, sort_order) VALUES
  -- 5/2 == 2 는 C 초보자 버그 1위다. 실습과 채점이 아주 명확하다.
  ('c', 'type-cast',      '형변환',              'Type casting',            '기초',     2,  4),
  -- if 와 별개 문법이고 fallthrough 라는 함정이 있다.
  ('c', 'switch',         'switch 문',           'Switch statement',        '제어',     2,  6),
  ('c', 'for-loop',       'for 반복문',           'For loops',               '제어',     2,  8),
  ('c', 'break-continue', 'break 와 continue',   'Break and continue',      '제어',     2,  9),
  -- extern 은 빼고 static 만 다룬다. extern 은 다중 파일 전제라 단일 파일
  -- 실행 환경에서 쓸 이유가 없다.
  ('c', 'static-scope',   'static 과 변수 범위',   'Static and scope',        '구조',     3, 11),
  -- #include <stdio.h> 없이 C 코드를 못 쓴다. 다중 파일 얘기는 다루지 않는다.
  -- 카테고리를 구조로 둔 건 Python 의 표준 라이브러리 사용과 같은 기준이다.
  ('c', 'preprocessor',   '전처리기',             'Preprocessor',            '구조',     2, 12),
  -- strlen/strcpy/strcmp 없이 C 문자열 문제를 낼 수 없다.
  ('c', 'string-funcs',   '문자열 처리 함수',      'String functions',        '자료구조', 3, 15),
  -- fgets 의 버퍼 크기를 설명하려면 배열과 문자열을 이미 알아야 한다. 그래서
  -- 입출력 카테고리인데도 문자열 뒤에 둔다.
  ('c', 'safe-input',     '안전한 입력 처리',      'Safe input handling',     '입출력',   3, 16),
  -- C 학습자 최대 난관. 포인터 산술과 배열-포인터 등가성을 포인터 하나에
  -- 다 밀어 넣지 않는다.
  ('c', 'array-pointers', '포인터와 배열의 관계',   'Pointers and arrays',     '메모리',   4, 20)
ON CONFLICT (language_code, slug) DO NOTHING;
