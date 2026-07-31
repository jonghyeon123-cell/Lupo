import { GRADING, askModel } from "./model";

// 채점 모델 호출. /solve 와 /learning 이 같은 것을 쓴다.
//
// 두 곳이 같은 프롬프트를 따로 갖고 있으면 한쪽만 고쳐진다 — 채점 기준이
// 페이지마다 달라지는 셈이다. 그래서 "무엇을 물어볼지" 는 여기 한 곳에 두고,
// 로그인 확인·소유권 확인·결과 저장은 각자 다르므로 부르는 쪽에 남긴다.
//
// 실패하면 ModelError 를 던진다. 부르는 쪽이 화면에 맞게 받는다.
export type Grade = {
  passed: boolean;
  output: string;
  feedback: string;
};

export async function gradeCode(input: {
  // 표시용 언어 이름(languageLabel 의 결과). 코드가 아니라 프롬프트에 들어간다.
  language: string;
  title: string;
  statement: string;
  code: string;
}): Promise<Grade> {
  const parsed = await askModel(GRADING, {
    system:
      "너는 코딩 학습 채점자다. 코드를 읽고 문제를 푸는지 판단한다. JSON 으로만 답한다.",
    prompt: [
      `언어: ${input.language}`,
      `문제 제목: ${input.title}`,
      `문제 내용: ${input.statement}`,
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

  return {
    passed: parsed.passed === true,
    output: typeof parsed.output === "string" ? parsed.output : "",
    feedback: typeof parsed.feedback === "string" ? parsed.feedback : "",
  };
}
