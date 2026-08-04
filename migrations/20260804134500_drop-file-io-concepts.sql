-- 파일 입출력 관련 개념을 목록에서 뺀다.
--
-- 이유: 문제 생성이 만든 정답 코드는 Piston 에서 표준 입력만 받고 돌린다.
-- 파일을 여는 문제가 나오면 파일이 없어 "Error" 가 찍히고, 모델이 적어 낸 예제
-- 출력과 어긋나 예제와 정답이 통째로 버려진다. 도전 문제에서는 3분을 쓰고
-- 빈손으로 끝난다.
--
-- Piston 에 데이터 파일을 같이 올리는 길도 실제로 재 봤다. 파이썬은 되는데
-- C 는 막힌다 — C 패키지가 넘긴 파일을 전부 .c 로 바꿔 컴파일해서 data.txt 가
-- data.txt.c 가 되고 컴파일이 깨진다. 언어 하나만 되는 반쪽 지원이 제일 나쁜
-- 결과라 그 길은 접었다. 여는 건 Piston 컨테이너의 C 컴파일 스크립트를 덮어쓰는
-- 일이라 앱 코드 밖의 작업이다.
--
-- 파이썬은 이 둘이 '입출력' 분류의 전부라 분류가 통째로 사라진다.
-- C 는 '표준 입출력' 과 '안전한 입력 처리' 가 남는다.
--
-- 되돌리려면 20260729181526_seed-concepts.sql 과
-- 20260731100822_add-python-concepts.sql 의 해당 줄을 다시 넣으면 된다.
-- 다만 아래 CASCADE 로 지워지는 기록은 돌아오지 않는다.

-- concepts 를 가리키는 외래키는 user_concepts / problem_concepts /
-- learning_messages 가 ON DELETE CASCADE, submissions 가 ON DELETE SET NULL 이다.
-- 확인 시점에 딸려 지워지는 것: 학습 기록 2건, 기존 문제의 개념 태그 11건.
-- 문제 자체는 남고 태그만 빠진다.
DELETE FROM public.concepts
 WHERE (language_code = 'python' AND slug IN ('file-io', 'with-statement'))
    OR (language_code = 'c' AND slug = 'file-io');
