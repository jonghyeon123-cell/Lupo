import type { ProblemExample } from "./insforge/types";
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
  // 입출력 조건. 없으면 채점자가 출력 형식을 제멋대로 가정한다. 예전에는
  // /learning 쪽만 statement 에 손수 이어 붙여 넘겨서, 같은 채점기를 쓰면서도
  // 두 화면의 채점 근거가 달랐다. 무엇을 물어볼지는 이 파일이 정한다.
  inputSpec?: string | null;
  outputSpec?: string | null;
  code: string;
  // 문제를 만들 때 정답 코드를 실제로 돌려 얻은 입출력. 짐작이 아니라 실행된
  // 값이라 채점자가 기댈 기준이 된다. 없는 문제도 있어 선택이다.
  examples?: ProblemExample[] | null;
  // 예시 정답.
  solutionCode?: string | null;
}): Promise<Grade> {
  const examples = input.examples ?? [];

  const parsed = await askModel(GRADING, {
    system:
      "너는 코딩 학습 채점자다. 코드를 읽고 문제를 푸는지 판단한다. JSON 으로만 답한다.",
    prompt: [
      `언어: ${input.language}`,
      `문제 제목: ${input.title}`,
      `문제 내용: ${input.statement}`,
      input.inputSpec ? `입력: ${input.inputSpec}` : "",
      input.outputSpec ? `출력: ${input.outputSpec}` : "",
      examples.length
        ? [
            "아래는 이 문제의 입출력 예시다. 실제로 실행해 얻은 값이므로 이대로 나와야 한다.",
            ...examples.map((example, index) =>
              [
                `예제 ${index + 1} 입력:`,
                "```",
                example.input,
                "```",
                `예제 ${index + 1} 출력:`,
                "```",
                example.output,
                "```",
              ].join("\n"),
            ),
          ].join("\n")
        : "",
      input.solutionCode
        ? [
            // 이 줄이 없으면 채점자가 예시 정답과 글자가 다르다는 이유로 멀쩡한
            // 코드를 틀렸다고 한다. 학습자마다 쓰는 모양이 다른 게 정상이다.
            "아래는 예시 정답이다. 정답은 하나가 아니므로 학습자 코드가 이것과 같은 모양인지 보지 말고, 같은 결과를 내는지로만 판단하라.",
            "```",
            input.solutionCode,
            "```",
          ].join("\n")
        : "",
      "학습자가 작성한 코드:",
      "```",
      input.code,
      "```",
      "이 코드가 문제를 올바르게 푸는지 판단하라.",
      "JSON 으로만 답하라. 키는 passed(boolean), output(string), feedback(string).",
      examples.length
        ? "output 에는 예제 1 의 입력을 넣고 이 코드를 실행했을 때 나오는 출력만 적는다. 설명 문장을 섞지 마라."
        : "output 에는 이 코드를 실행했을 때 나올 것으로 보이는 결과를 적는다.",
      "feedback 은 한국어로 설명하고 틀렸다면 어디가 왜 틀렸는지 짚는다.",
    ]
      .filter(Boolean)
      .join("\n"),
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
