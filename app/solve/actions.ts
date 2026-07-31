"use server";

import { gradeCode, type Grade } from "@/app/lib/grade";
import { createInsforgeServerClient } from "@/app/lib/insforge/server";
import { languageLabel } from "@/app/lib/languages";
import { GRADING, ModelError } from "@/app/lib/model";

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
    .select("title, statement, language_code")
    .eq("id", input.problemId)
    .eq("user_id", userId)
    .limit(1);

  const problem = (
    data as { title: string; statement: string; language_code: string }[] | null
  )?.[0];
  if (!problem) return { result: null, error: "문제를 찾지 못했습니다." };

  let result: GradeResult;
  try {
    result = await gradeCode({
      language: languageLabel(problem.language_code),
      title: problem.title,
      statement: problem.statement,
      code: input.code,
    });
  } catch (error) {
    if (error instanceof ModelError) return { result: null, error: error.message };
    throw error;
  }

  // 채점 기록. 저장 실패는 채점 결과를 막지 않는다.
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
