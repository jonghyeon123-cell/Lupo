// InsForge public 스키마 테이블 타입 (migrations/20260729045600_create-lupo-core.sql 기준)

export type LanguageCode = "python" | "c" | "verilog";
export type Locale = "ko" | "en";
export type ProblemSource = "generated" | "analyzed" | "manual";
export type ConceptStatus = "learning" | "learned";
export type SubmissionStatus = "draft" | "submitted" | "solved" | "failed";
export type AnalysisConceptKind = "concept" | "library";
export type LearningRole = "tutor" | "user";

// public.users. 인증 정보는 auth.users 가 갖고, 여기에는 앱 전용 프로필만 둔다.
export interface AppUser {
  id: string;
  email: string;
  name: string | null;
  avatar_url: string | null;
  locale: Locale;
  preferred_language_code: string | null;
  // 시작 질문을 이미 한 언어 코드들. /learning 이 언어마다 한 번만 묻는 근거다.
  onboarded_languages: string[];
  last_signed_in_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface Language {
  code: string;
  name_ko: string;
  name_en: string;
  is_active: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface Concept {
  id: string;
  language_code: string;
  slug: string;
  name_ko: string;
  name_en: string;
  description_ko: string | null;
  description_en: string | null;
  category: string | null;
  difficulty: number;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface UserConcept {
  user_id: string;
  concept_id: string;
  status: ConceptStatus;
  note: string | null;
  learned_at: string | null;
  created_at: string;
  updated_at: string;
}

// problems.examples 의 한 칸. output 은 모델이 적어 낸 값이 아니라 정답 코드를
// 실제로 실행해 나온 결과다. explanation 은 모델이 빼먹을 수 있어 없어도 된다.
export interface ProblemExample {
  input: string;
  output: string;
  explanation: string | null;
}

export interface Problem {
  id: string;
  user_id: string;
  language_code: string;
  source: ProblemSource;
  title: string;
  statement: string;
  input_spec: string | null;
  output_spec: string | null;
  // 실행으로 확인하지 못한 문제는 NULL 이다. 있는 문제만 예제를 보여준다.
  examples: ProblemExample[] | null;
  starter_code: string | null;
  solution_code: string | null;
  // 1~5 척도. /learning 의 "문제 하나 더" 가 개념 난이도를 여기 넣는다.
  difficulty: number | null;
  // 도전 문제 경로로 만들었는지. difficulty 와 다른 것을 뜻한다 — 척도 위의
  // 한 값이 아니라 어느 경로로 만들었느냐다.
  hard: boolean;
  llm_model: string | null;
  created_at: string;
  updated_at: string;
}

export interface ProblemConcept {
  problem_id: string;
  concept_id: string;
  user_id: string;
  created_at: string;
}

export interface Submission {
  id: string;
  user_id: string;
  problem_id: string | null;
  language_code: string;
  code: string;
  status: SubmissionStatus;
  feedback: string | null;
  created_at: string;
  updated_at: string;
}

export interface Analysis {
  id: string;
  user_id: string;
  language_code: string;
  problem_id: string | null;
  problem_text: string | null;
  code: string | null;
  summary: string | null;
  approach: string | null;
  llm_model: string | null;
  created_at: string;
  updated_at: string;
}

export interface AnalysisConcept {
  id: string;
  analysis_id: string;
  user_id: string;
  concept_id: string | null;
  label: string;
  kind: AnalysisConceptKind;
  reason: string | null;
  created_at: string;
}

// public.learning_messages (migrations/20260731092231_create-learning-chat.sql)
// 개념 하나가 대화방 하나다. (user_id, concept_id) 로 묶어 시각순으로 읽는다.
// 덧붙이기 전용이라 updated_at 이 없다.
export interface LearningMessage {
  id: string;
  user_id: string;
  concept_id: string;
  role: LearningRole;
  content: string;
  // 연습 문제 / 사용자 코드 / 채점 결과. 담는 모양은 5단계에서 정한다.
  payload: unknown | null;
  created_at: string;
}
