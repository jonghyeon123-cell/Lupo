-- Lupo core schema
-- 문제 생성 / 문제 분석 / 학습 기록 기능을 위한 기본 테이블

-- ---------------------------------------------------------------------------
-- 공통 헬퍼: 소유자(user_id) 변경 차단
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.prevent_user_id_change()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public, pg_temp
AS $$
BEGIN
  IF NEW.user_id IS DISTINCT FROM OLD.user_id THEN
    RAISE EXCEPTION 'user_id cannot be changed';
  END IF;
  RETURN NEW;
END;
$$;

-- ---------------------------------------------------------------------------
-- languages: 지원 언어 카탈로그 (현재 python / c / verilog, 추후 확장)
-- ---------------------------------------------------------------------------
CREATE TABLE public.languages (
  code        TEXT PRIMARY KEY,
  name_ko     TEXT NOT NULL,
  name_en     TEXT NOT NULL,
  is_active   BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order  INTEGER NOT NULL DEFAULT 0,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO public.languages (code, name_ko, name_en, sort_order) VALUES
  ('python',  '파이썬', 'Python',  1),
  ('c',       'C 언어', 'C',       2),
  ('verilog', '베릴로그', 'Verilog', 3);

-- ---------------------------------------------------------------------------
-- concepts: 언어별 개념 카탈로그 (한국어/영어 병기)
-- ---------------------------------------------------------------------------
CREATE TABLE public.concepts (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  language_code  TEXT NOT NULL REFERENCES public.languages(code) ON DELETE CASCADE,
  slug           TEXT NOT NULL,
  name_ko        TEXT NOT NULL,
  name_en        TEXT NOT NULL,
  description_ko TEXT,
  description_en TEXT,
  category       TEXT,
  difficulty     SMALLINT NOT NULL DEFAULT 1 CHECK (difficulty BETWEEN 1 AND 5),
  sort_order     INTEGER NOT NULL DEFAULT 0,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (language_code, slug)
);

CREATE INDEX idx_concepts_language_code ON public.concepts (language_code, sort_order);

-- ---------------------------------------------------------------------------
-- user_concepts: 학습한 개념 체크리스트
-- ---------------------------------------------------------------------------
CREATE TABLE public.user_concepts (
  user_id    UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  concept_id UUID NOT NULL REFERENCES public.concepts(id) ON DELETE CASCADE,
  status     TEXT NOT NULL DEFAULT 'learned' CHECK (status IN ('learning', 'learned')),
  note       TEXT,
  learned_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, concept_id)
);

CREATE INDEX idx_user_concepts_concept_id ON public.user_concepts (concept_id);

-- ---------------------------------------------------------------------------
-- problems: 저장된 문제 (생성 / 분석 / 직접 입력)
-- ---------------------------------------------------------------------------
CREATE TABLE public.problems (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  language_code TEXT NOT NULL REFERENCES public.languages(code),
  source        TEXT NOT NULL DEFAULT 'generated' CHECK (source IN ('generated', 'analyzed', 'manual')),
  title         TEXT NOT NULL,
  statement     TEXT NOT NULL,
  input_spec    TEXT,
  output_spec   TEXT,
  starter_code  TEXT,
  solution_code TEXT,
  difficulty    SMALLINT CHECK (difficulty BETWEEN 1 AND 5),
  llm_model     TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_problems_user_id ON public.problems (user_id, created_at DESC);
CREATE INDEX idx_problems_language_code ON public.problems (language_code);

-- ---------------------------------------------------------------------------
-- problem_concepts: 문제에 사용된 개념
-- ---------------------------------------------------------------------------
CREATE TABLE public.problem_concepts (
  problem_id UUID NOT NULL REFERENCES public.problems(id) ON DELETE CASCADE,
  concept_id UUID NOT NULL REFERENCES public.concepts(id) ON DELETE CASCADE,
  user_id    UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (problem_id, concept_id)
);

CREATE INDEX idx_problem_concepts_user_id ON public.problem_concepts (user_id);
CREATE INDEX idx_problem_concepts_concept_id ON public.problem_concepts (concept_id);

-- ---------------------------------------------------------------------------
-- submissions: 문제 풀이 공간에서 작성한 코드
-- ---------------------------------------------------------------------------
CREATE TABLE public.submissions (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  problem_id    UUID REFERENCES public.problems(id) ON DELETE CASCADE,
  language_code TEXT NOT NULL REFERENCES public.languages(code),
  code          TEXT NOT NULL DEFAULT '',
  status        TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'submitted', 'solved', 'failed')),
  feedback      TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_submissions_user_id ON public.submissions (user_id, created_at DESC);
CREATE INDEX idx_submissions_problem_id ON public.submissions (problem_id);

-- ---------------------------------------------------------------------------
-- analyses: 문제 분석 결과
-- ---------------------------------------------------------------------------
CREATE TABLE public.analyses (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  language_code TEXT NOT NULL REFERENCES public.languages(code),
  problem_id    UUID REFERENCES public.problems(id) ON DELETE SET NULL,
  problem_text  TEXT,
  code          TEXT,
  summary       TEXT,
  approach      TEXT,
  llm_model     TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_analyses_user_id ON public.analyses (user_id, created_at DESC);
CREATE INDEX idx_analyses_problem_id ON public.analyses (problem_id);

-- ---------------------------------------------------------------------------
-- analysis_concepts: 분석 결과가 제시한 개념 / 라이브러리
-- (카탈로그에 없는 항목도 있을 수 있어 concept_id 는 NULL 허용)
-- ---------------------------------------------------------------------------
CREATE TABLE public.analysis_concepts (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  analysis_id UUID NOT NULL REFERENCES public.analyses(id) ON DELETE CASCADE,
  user_id     UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  concept_id  UUID REFERENCES public.concepts(id) ON DELETE SET NULL,
  label       TEXT NOT NULL,
  kind        TEXT NOT NULL DEFAULT 'concept' CHECK (kind IN ('concept', 'library')),
  reason      TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_analysis_concepts_analysis_id ON public.analysis_concepts (analysis_id);
CREATE INDEX idx_analysis_concepts_user_id ON public.analysis_concepts (user_id);

-- ---------------------------------------------------------------------------
-- updated_at 자동 갱신
-- ---------------------------------------------------------------------------
CREATE TRIGGER languages_updated_at BEFORE UPDATE ON public.languages
  FOR EACH ROW EXECUTE FUNCTION system.update_updated_at();
CREATE TRIGGER concepts_updated_at BEFORE UPDATE ON public.concepts
  FOR EACH ROW EXECUTE FUNCTION system.update_updated_at();
CREATE TRIGGER user_concepts_updated_at BEFORE UPDATE ON public.user_concepts
  FOR EACH ROW EXECUTE FUNCTION system.update_updated_at();
CREATE TRIGGER problems_updated_at BEFORE UPDATE ON public.problems
  FOR EACH ROW EXECUTE FUNCTION system.update_updated_at();
CREATE TRIGGER submissions_updated_at BEFORE UPDATE ON public.submissions
  FOR EACH ROW EXECUTE FUNCTION system.update_updated_at();
CREATE TRIGGER analyses_updated_at BEFORE UPDATE ON public.analyses
  FOR EACH ROW EXECUTE FUNCTION system.update_updated_at();

-- ---------------------------------------------------------------------------
-- 소유자 변경 차단
-- ---------------------------------------------------------------------------
CREATE TRIGGER user_concepts_owner_guard BEFORE UPDATE ON public.user_concepts
  FOR EACH ROW EXECUTE FUNCTION public.prevent_user_id_change();
CREATE TRIGGER problems_owner_guard BEFORE UPDATE ON public.problems
  FOR EACH ROW EXECUTE FUNCTION public.prevent_user_id_change();
CREATE TRIGGER problem_concepts_owner_guard BEFORE UPDATE ON public.problem_concepts
  FOR EACH ROW EXECUTE FUNCTION public.prevent_user_id_change();
CREATE TRIGGER submissions_owner_guard BEFORE UPDATE ON public.submissions
  FOR EACH ROW EXECUTE FUNCTION public.prevent_user_id_change();
CREATE TRIGGER analyses_owner_guard BEFORE UPDATE ON public.analyses
  FOR EACH ROW EXECUTE FUNCTION public.prevent_user_id_change();
CREATE TRIGGER analysis_concepts_owner_guard BEFORE UPDATE ON public.analysis_concepts
  FOR EACH ROW EXECUTE FUNCTION public.prevent_user_id_change();

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
ALTER TABLE public.languages         ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.concepts          ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_concepts     ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.problems          ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.problem_concepts  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.submissions       ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.analyses          ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.analysis_concepts ENABLE ROW LEVEL SECURITY;

-- 카탈로그: 누구나 읽기, 쓰기는 관리자만
CREATE POLICY "languages readable by everyone" ON public.languages
  FOR SELECT TO anon, authenticated USING (TRUE);
CREATE POLICY "concepts readable by everyone" ON public.concepts
  FOR SELECT TO anon, authenticated USING (TRUE);

-- user_concepts
CREATE POLICY "own user_concepts select" ON public.user_concepts
  FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));
CREATE POLICY "own user_concepts insert" ON public.user_concepts
  FOR INSERT TO authenticated WITH CHECK (user_id = (SELECT auth.uid()));
CREATE POLICY "own user_concepts update" ON public.user_concepts
  FOR UPDATE TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));
CREATE POLICY "own user_concepts delete" ON public.user_concepts
  FOR DELETE TO authenticated USING (user_id = (SELECT auth.uid()));

-- problems
CREATE POLICY "own problems select" ON public.problems
  FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));
CREATE POLICY "own problems insert" ON public.problems
  FOR INSERT TO authenticated WITH CHECK (user_id = (SELECT auth.uid()));
CREATE POLICY "own problems update" ON public.problems
  FOR UPDATE TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));
CREATE POLICY "own problems delete" ON public.problems
  FOR DELETE TO authenticated USING (user_id = (SELECT auth.uid()));

-- problem_concepts
CREATE POLICY "own problem_concepts select" ON public.problem_concepts
  FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));
CREATE POLICY "own problem_concepts insert" ON public.problem_concepts
  FOR INSERT TO authenticated WITH CHECK (user_id = (SELECT auth.uid()));
CREATE POLICY "own problem_concepts update" ON public.problem_concepts
  FOR UPDATE TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));
CREATE POLICY "own problem_concepts delete" ON public.problem_concepts
  FOR DELETE TO authenticated USING (user_id = (SELECT auth.uid()));

-- submissions
CREATE POLICY "own submissions select" ON public.submissions
  FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));
CREATE POLICY "own submissions insert" ON public.submissions
  FOR INSERT TO authenticated WITH CHECK (user_id = (SELECT auth.uid()));
CREATE POLICY "own submissions update" ON public.submissions
  FOR UPDATE TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));
CREATE POLICY "own submissions delete" ON public.submissions
  FOR DELETE TO authenticated USING (user_id = (SELECT auth.uid()));

-- analyses
CREATE POLICY "own analyses select" ON public.analyses
  FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));
CREATE POLICY "own analyses insert" ON public.analyses
  FOR INSERT TO authenticated WITH CHECK (user_id = (SELECT auth.uid()));
CREATE POLICY "own analyses update" ON public.analyses
  FOR UPDATE TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));
CREATE POLICY "own analyses delete" ON public.analyses
  FOR DELETE TO authenticated USING (user_id = (SELECT auth.uid()));

-- analysis_concepts
CREATE POLICY "own analysis_concepts select" ON public.analysis_concepts
  FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));
CREATE POLICY "own analysis_concepts insert" ON public.analysis_concepts
  FOR INSERT TO authenticated WITH CHECK (user_id = (SELECT auth.uid()));
CREATE POLICY "own analysis_concepts update" ON public.analysis_concepts
  FOR UPDATE TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));
CREATE POLICY "own analysis_concepts delete" ON public.analysis_concepts
  FOR DELETE TO authenticated USING (user_id = (SELECT auth.uid()));

-- ---------------------------------------------------------------------------
-- 권한
-- ---------------------------------------------------------------------------
GRANT USAGE ON SCHEMA public TO anon, authenticated;

-- 카탈로그는 읽기 전용
REVOKE INSERT, UPDATE, DELETE ON public.languages FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.concepts  FROM anon, authenticated;
GRANT SELECT ON public.languages TO anon, authenticated;
GRANT SELECT ON public.concepts  TO anon, authenticated;

-- 사용자 소유 테이블
REVOKE ALL ON public.user_concepts     FROM anon;
REVOKE ALL ON public.problems          FROM anon;
REVOKE ALL ON public.problem_concepts  FROM anon;
REVOKE ALL ON public.submissions       FROM anon;
REVOKE ALL ON public.analyses          FROM anon;
REVOKE ALL ON public.analysis_concepts FROM anon;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.user_concepts     TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.problems          TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.problem_concepts  TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.submissions       TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.analyses          TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.analysis_concepts TO authenticated;
