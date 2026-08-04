"use server";

import { gradeCode, type Grade } from "@/app/lib/grade";
import { createInsforgeServerClient } from "@/app/lib/insforge/server";
import type { Problem } from "@/app/lib/insforge/types";
import { languageLabel } from "@/app/lib/languages";
import { GRADING, ModelError } from "@/app/lib/model";
import { hasSolved } from "./solved";

// 채점 프롬프트는 /learning 과 공유한다(app/lib/grade.ts). 이름은 그대로 둔다 —
// 부르는 쪽을 건드릴 이유가 없다.
export type GradeResult = Grade;

export async function gradeSolution(input: {
  problemId: string;
  code: string;
}): Promise<{ result: GradeResult | null; error: string | null }> {
  if (!GRADING.apiKey)
    return { result: null, error: "GRADING_API_KEY 가 설정되지 않았습니다." };
  if (!input.code.trim())
    return { result: null, error: "채점할 코드가 비어 있습니다." };

  const insforge = await createInsforgeServerClient();
  const { data: userData } = await insforge.auth.getCurrentUser();
  const userId = userData?.user?.id;
  if (!userId) return { result: null, error: "로그인이 필요합니다." };

  // 서버 액션은 그 자체로 열린 엔드포인트다. 문제 본문과 언어를 클라이언트에서
  // 받지 않고 소유권을 걸어 DB 에서 다시 읽는다. 남의 문제 id 로는 아무것도
  // 채점되지 않는다.
  const { data } = await insforge.database
    .from("problems")
    .select(
      "title, statement, input_spec, output_spec, language_code, examples, solution_code",
    )
    .eq("id", input.problemId)
    .eq("user_id", userId)
    .limit(1);

  const problem = (
    data as
      | (Pick<
          Problem,
          | "title"
          | "statement"
          | "input_spec"
          | "output_spec"
          | "language_code"
          | "examples"
          | "solution_code"
        >)[]
      | null
  )?.[0];
  if (!problem) return { result: null, error: "문제를 찾지 못했습니다." };

  let result: GradeResult;
  try {
    result = await gradeCode({
      language: languageLabel(problem.language_code),
      title: problem.title,
      statement: problem.statement,
      inputSpec: problem.input_spec,
      outputSpec: problem.output_spec,
      code: input.code,
      // 검증된 예제와 정답이 있으면 함께 넘긴다. 채점자가 출력 형식을 짐작하지
      // 않아도 되고, 이 판정이 곧 정답 공개의 문이라 정확할수록 좋다.
      examples: problem.examples,
      solutionCode: problem.solution_code,
    });
  } catch (error) {
    if (error instanceof ModelError) return { result: null, error: error.message };
    throw error;
  }

  // 채점 기록. 저장 실패는 채점 결과를 막지 않는다.
  // 이 줄이 정답 공개의 근거이기도 하다 — revealSolution 이 status 를 다시 읽는다.
  await insforge.database.from("submissions").insert([
    {
      user_id: userId,
      problem_id: input.problemId,
      language_code: problem.language_code,
      code: input.code,
      status: result.passed ? "solved" : "failed",
      feedback: result.feedback,
    },
  ]);

  return { result, error: null };
}

// 예시 정답 코드. 문제를 맞힌 뒤에만 내준다.
//
// 페이지를 그릴 때 함께 내려보내지 않고 이 액션으로 따로 가져오는 이유가 있다.
// 화면에서 감추기만 하면 개발자 도구로 다 보인다 — 잠긴 동안에는 코드가 아예
// 브라우저에 없어야 잠근 것이다. 화면의 잠금은 안내일 뿐이고, 진짜 문은 여기다.
//
// 소유권과 통과 여부를 둘 다 서버에서 다시 확인한다. 서버 액션은 그 자체로
// 열린 엔드포인트라, 남의 문제 id 를 넣거나 아직 못 푼 문제 id 를 넣어도
// 아무것도 나오지 않아야 한다.
export async function revealSolution(
  problemId: string,
): Promise<{ code: string | null; error: string | null }> {
  const insforge = await createInsforgeServerClient();
  const { data: userData } = await insforge.auth.getCurrentUser();
  const userId = userData?.user?.id;
  if (!userId) return { code: null, error: "로그인이 필요합니다." };

  // 둘 다 problemId 와 userId 만 있으면 되므로 서로 기다릴 이유가 없다.
  const [{ data }, solved] = await Promise.all([
    insforge.database
      .from("problems")
      .select("solution_code")
      .eq("id", problemId)
      .eq("user_id", userId)
      .limit(1),
    hasSolved(insforge, problemId, userId),
  ]);

  const solution = (data as { solution_code: string | null }[] | null)?.[0]
    ?.solution_code;
  // 남의 문제거나, 실행으로 확인하지 못해 정답을 저장하지 않은 문제다.
  // 둘을 같은 문구로 묶어 남의 문제가 있는지 없는지도 알려주지 않는다.
  if (!solution)
    return { code: null, error: "이 문제에는 예시 정답 코드가 없습니다." };

  if (!solved)
    return { code: null, error: "문제를 맞히면 예시 정답 코드를 볼 수 있습니다." };

  return { code: solution, error: null };
}
