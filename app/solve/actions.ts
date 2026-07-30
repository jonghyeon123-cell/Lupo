"use server";

import { createInsforgeServerClient } from "@/app/lib/insforge/server";
import { languageLabel } from "@/app/lib/languages";
import { ModelError, askModel } from "@/app/lib/model";

export type GradeResult = {
  passed: boolean;
  output: string;
  feedback: string;
};

export async function gradeSolution(input: {
  problemId: string;
  code: string;
}): Promise<{ result: GradeResult | null; error: string | null }> {
  const apiKey = process.env.GRADING_API_KEY;
  if (!apiKey)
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

  const language = languageLabel(problem.language_code);

  let parsed: Record<string, unknown>;
  try {
    parsed = await askModel(apiKey, {
      system:
        "너는 코딩 학습 채점자다. 코드를 읽고 문제를 푸는지 판단한다. JSON 으로만 답한다.",
      prompt: [
        `언어: ${language}`,
        `문제 제목: ${problem.title}`,
        `문제 내용: ${problem.statement}`,
        "학습자가 작성한 코드:",
        "```",
        input.code,
        "```",
        "이 코드가 문제를 올바르게 푸는지 판단하라.",
        "JSON 으로만 답하라. 키는 passed(boolean), output(string), feedback(string).",
        "output 에는 이 코드를 실행했을 때 나올 것으로 보이는 결과를 적는다.",
        "feedback 은 한국어로 설명하고 틀렸다면 어디가 왜 틀렸는지 짚는다.",
      ].join("\n"),
      shape: {
        passed: "boolean",
        // 출력이 없는 문제도 있으므로 빈 문자열을 허용한다.
        output: "string?",
        feedback: "string",
      },
    });
  } catch (error) {
    if (error instanceof ModelError) return { result: null, error: error.message };
    throw error;
  }

  const result: GradeResult = {
    passed: parsed.passed === true,
    output: typeof parsed.output === "string" ? parsed.output : "",
    feedback: typeof parsed.feedback === "string" ? parsed.feedback : "",
  };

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
