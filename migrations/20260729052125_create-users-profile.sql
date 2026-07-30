-- public.users: 앱에서 사용하는 사용자 프로필
-- 인증 자체는 InsForge 가 관리하는 auth.users 가 담당하고,
-- 이 테이블은 앱 전용 정보(표시 이름, 아바타, 언어 설정)를 보관한다.
-- auth.users 는 빌트인 객체라 트리거를 달지 않고, 로그인 콜백에서 upsert 로 동기화한다.

CREATE TABLE public.users (
  id                      UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email                   TEXT NOT NULL,
  name                    TEXT,
  avatar_url              TEXT,
  -- 사이트 표시 언어. 영어 버전 대응.
  locale                  TEXT NOT NULL DEFAULT 'ko' CHECK (locale IN ('ko', 'en')),
  -- 기본 학습 언어(python / c / verilog). 미선택 상태 허용.
  preferred_language_code TEXT REFERENCES public.languages(code) ON DELETE SET NULL,
  last_signed_in_at       TIMESTAMPTZ,
  created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_users_preferred_language_code
  ON public.users (preferred_language_code);

CREATE TRIGGER users_updated_at BEFORE UPDATE ON public.users
  FOR EACH ROW EXECUTE FUNCTION system.update_updated_at();

-- ---------------------------------------------------------------------------
-- RLS: 본인 행만 읽고 쓴다. 삭제는 auth.users 삭제 시 CASCADE 로만 발생.
-- ---------------------------------------------------------------------------
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;

CREATE POLICY "own users select" ON public.users
  FOR SELECT TO authenticated USING (id = (SELECT auth.uid()));
CREATE POLICY "own users insert" ON public.users
  FOR INSERT TO authenticated WITH CHECK (id = (SELECT auth.uid()));
CREATE POLICY "own users update" ON public.users
  FOR UPDATE TO authenticated
  USING (id = (SELECT auth.uid()))
  WITH CHECK (id = (SELECT auth.uid()));

-- ---------------------------------------------------------------------------
-- 권한
-- ---------------------------------------------------------------------------
REVOKE ALL ON public.users FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.users TO authenticated;
