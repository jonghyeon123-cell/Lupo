-- Verilog 개념을 14개에서 18개로 개편한다. Python(21) / C(22) 보다 적은 것은
-- 정상이다. Verilog 는 자료구조도 파일 입출력도 문자열도 없어 언어 범위가 좁다.
--
-- 하는 일
--   1. testbench 를 14번에서 7번으로 올리고 범위를 넓힌다
--   2. 기존 13개를 새 자리로 옮긴다
--   3. 새 개념 4개를 넣는다
-- 삭제는 없다. 기존 14개를 모두 유지하므로 CASCADE 로 날아가는 링크가 없다.
--
-- testbench 를 7번으로 올리는 이유 (이번 개편의 핵심):
--   Verilog 는 테스트벤치 없이 vvp 가 실행할 것이 없다. 모듈만 써서는 stdout 에
--   한 글자도 안 나온다. Piston 은 단일 파일만 받으므로 벤치를 따로 둘 수도 없다
--   (app/lib/piston.ts 의 fileName.verilog = "main").
--   14번에 두면 개념 1~13 동안 "코드를 쓰고 실행해 본다"가 성립하지 않는다.
--   assign(6번)에서 첫 회로가 생기니 그 직후가 제자리다. 7번부터는 모든 개념이
--   실습·채점된다. 1~6번은 튜터가 테스트벤치를 제공하고 학생은 모듈 본문만
--   채우는 방식으로 5단계에서 처리한다.
--
-- testbench 에 흡수한 것들 (쪼개면 각 세션이 반쪽이 된다):
--   initial 블록        - 없으면 자극(stimulus)이 없다
--   지연 제어 / 클럭 생성 - 없으면 클럭이 없다 (#5, always #5 clk = ~clk)
--   시스템 태스크        - 없으면 출력이 없다 ($display, $monitor, $finish)
--   합성 가능 여부       - 개념이 아니라 관점이다. 테스트벤치가 곧 합성 안 되는
--                         코드라서 여기서 저절로 다뤄진다.
--   셋이 다 있어야 테스트벤치 하나가 성립하므로 한 덩어리로 둔다.
--
-- 다른 개념에 흡수한 것들:
--   의도치 않은 래치 추론 -> always-comb. 개념이 아니라 그 블록의 함정이다.
--   타이밍/이벤트 제어    -> always-ff. @(posedge clk) 는 순차 always 의 핵심
--                          문법 그 자체다. 기초에 두면 순차논리를 모르는 상태에서
--                          posedge 를 배우는 거꾸로 된 순서가 된다.
--   포트 연결 방식        -> instantiation. 인스턴스화를 배우며 이름/위치 기반을
--                          같이 본다.
--
-- 넣지 않은 것과 이유:
--   함수와 태스크   - 실습은 되지만 초급~중급 Verilog 에서 거의 안 쓴다
--   generate 문     - 중급 상위. 파라미터 + 인스턴스화 선행이 필요하다
--   casex / casez   - if-case 에 흡수 가능하고, casex 는 합성 결과가 시뮬레이션과
--                     어긋날 수 있어 현대 설계에서 권장되지 않는다
--   계층적 설계 / 버스 인터페이스 - 계층은 instantiation 으로 덮이고, 버스는
--                     중급 상위 프로젝트 영역이다

-- ---------------------------------------------------------------------------
-- 1. testbench 확장. slug 과 id 를 유지하므로 problem_concepts 링크가 살아남는다.
-- 난이도도 4에서 2로 내린다 - 7번 자리에 맞고, 벤치 작성 자체는 어렵지 않다.
-- ---------------------------------------------------------------------------
UPDATE public.concepts
   SET name_ko = '테스트벤치와 시뮬레이션',
       name_en = 'Testbench and simulation',
       difficulty = 2
 WHERE language_code = 'verilog'
   AND slug = 'testbench';

-- ---------------------------------------------------------------------------
-- 2. 기존 14개를 새 자리로 옮긴다.
-- (language_code, sort_order) 인덱스는 UNIQUE 가 아니라서 옮기는 중에 값이
-- 겹쳐도 문제되지 않는다.
-- ---------------------------------------------------------------------------
UPDATE public.concepts AS c
   SET sort_order = v.ord
  FROM (VALUES
    ('module-port',     1),
    ('net-reg',         2),
    ('operators',       4),
    ('assign',          6),
    ('testbench',       7),
    ('always-comb',     8),
    ('if-case',         9),
    ('always-ff',      10),
    ('blocking',       11),
    ('parameters',     13),
    ('instantiation',  14),
    ('counter',        15),
    ('shift-register', 16),
    ('fsm',            17)
  ) AS v(slug, ord)
 WHERE c.language_code = 'verilog'
   AND c.slug = v.slug;

-- ---------------------------------------------------------------------------
-- 3. 새 개념 4개
-- ---------------------------------------------------------------------------
INSERT INTO public.concepts (language_code, slug, name_ko, name_en, category, difficulty, sort_order) VALUES
  -- 4'b1010, 8'hFF. 이거 없이 Verilog 코드를 못 쓴다.
  ('verilog', 'literals',     '리터럴과 숫자 표현법',  'Literals and number formats', '기초',     1,  3),
  -- a[3:1], {a,b}, {4{1'b0}}. Verilog 특유 문법이고 분량이 있어 operators 에
  -- 흡수하면 그 세션이 과밀해진다.
  ('verilog', 'bit-select',   '비트 슬라이싱과 연결',  'Bit select and concatenation', '기초',    2,  5),
  -- always @(posedge clk or negedge rst_n). 카운터보다 앞에 둔다 - 카운터에
  -- 리셋이 필요하다.
  ('verilog', 'reset',        '리셋 설계',           'Reset design',                '순차논리', 3, 12),
  -- reg [7:0] mem [0:255]. Verilog 에는 배열 개념이 다른 어디에도 없다.
  ('verilog', 'memory-array', '메모리 배열 모델링',    'Memory array modeling',       '순차논리', 4, 18)
ON CONFLICT (language_code, slug) DO NOTHING;
