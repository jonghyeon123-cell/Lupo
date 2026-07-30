import OpenAI from "openai";

// 문제 생성(app/generate/actions.ts)과 채점(app/solve/actions.ts)이 같은 모델을
// 쓴다. 키와 프롬프트, 기대 스키마만 다르므로 호출부는 여기 한 곳에 둔다.
// 서버 액션에서만 들여온다. 클라이언트로 새면 API 키가 번들에 들어간다.

// DeepSeek 은 OpenAI 호환이라 공식 openai SDK 에 base URL 만 바꿔 쓴다.
const BASE_URL = "https://api.deepseek.com";
// 생성과 채점이 같은 모델을 쓴다. GENERATING_MODEL 로 둘 다 덮어쓴다.
export const MODEL = process.env.GENERATING_MODEL ?? "deepseek-v4-pro";

// 실패 사유는 삼키지 않고 한국어 메시지로 바꿔 화면까지 올린다.
export class ModelError extends Error {}

// json_object 는 문법만 보장하므로 키와 타입은 받은 뒤에 확인한다.
//   "string"        비어 있지 않은 문자열
//   "string?"       문자열, 빈 값 허용 (출력이 없는 문제의 실행 결과 등)
//   "string | null" 문자열 또는 null
export type FieldType = "string" | "string?" | "string | null" | "boolean";

function checkShape(
  value: unknown,
  shape: Record<string, FieldType>,
): string[] {
  if (typeof value !== "object" || value === null || Array.isArray(value))
    return ["최상위가 객체가 아님"];

  const record = value as Record<string, unknown>;

  return Object.entries(shape).flatMap(([key, type]) => {
    const actual = record[key];
    if (type === "boolean")
      return typeof actual === "boolean" ? [] : [`${key}: boolean 이어야 함`];
    if (type === "string | null")
      return typeof actual === "string" || actual === null
        ? []
        : [`${key}: string 또는 null 이어야 함`];
    if (type === "string?")
      return typeof actual === "string" ? [] : [`${key}: string 이어야 함`];
    return typeof actual === "string" && actual
      ? []
      : [`${key}: 비어 있지 않은 string 이어야 함`];
  });
}

async function callModel(
  client: OpenAI,
  system: string,
  prompt: string,
): Promise<string> {
  let completion;
  try {
    completion = await client.chat.completions.create({
      model: MODEL,
      max_tokens: 8000,
      // ponytail: DeepSeek 은 json_schema 를 아직 안 받는다("This response_format
      // type is unavailable now"). json_object 로 문법만 잡고 키/타입은
      // checkShape 로 확인한다. 스키마가 열리면 이 검증은 지워도 된다.
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: system },
        { role: "user", content: prompt },
      ],
    });
  } catch (error) {
    if (error instanceof OpenAI.APIConnectionError)
      throw new ModelError("모델 서버에 연결하지 못했습니다.");
    if (error instanceof OpenAI.APIError) {
      if (error.status === 401)
        throw new ModelError("API 키가 유효하지 않습니다.");
      if (error.status === 402)
        throw new ModelError("잔액이 부족합니다. DeepSeek 계정을 확인해 주세요.");
      if (error.status === 429)
        throw new ModelError("요청이 몰렸습니다. 잠시 후 다시 시도해 주세요.");
      throw new ModelError(`모델 호출에 실패했습니다. (${error.status})`);
    }
    throw error;
  }

  const choice = completion.choices[0];
  if (choice?.finish_reason === "length")
    throw new ModelError("응답이 너무 길어 잘렸습니다. 개념 수를 줄여 보세요.");

  const content = choice?.message?.content;
  if (!content) throw new ModelError("응답이 비어 있습니다.");

  return content;
}

// 두 호출부가 같은 재시도가 필요하므로 여기 한 곳에 둔다.
// 형식이 어긋나면 원본을 로그로 남기고 보정 지시를 붙여 한 번만 더 부른다.
export async function askModel(
  apiKey: string,
  input: { system: string; prompt: string; shape: Record<string, FieldType> },
): Promise<Record<string, unknown>> {
  const client = new OpenAI({ apiKey, baseURL: BASE_URL });
  const keys = Object.entries(input.shape)
    .map(([key, type]) => `${key}(${type})`)
    .join(", ");

  let lastProblems: string[] = [];

  for (let attempt = 0; attempt < 2; attempt++) {
    const prompt =
      attempt === 0
        ? input.prompt
        : [
            input.prompt,
            "",
            `이전 응답의 형식이 잘못됐다: ${lastProblems.join(", ")}.`,
            `반드시 다음 키를 모두 포함한 JSON 만 출력하라: ${keys}.`,
            "다른 텍스트나 설명은 덧붙이지 마라.",
          ].join("\n");

    const content = await callModel(client, input.system, prompt);

    let parsed: unknown;
    try {
      parsed = JSON.parse(content);
    } catch {
      lastProblems = ["JSON 파싱 실패"];
      console.error(
        `[askModel] 시도 ${attempt + 1}: JSON 파싱 실패. 원본:`,
        content.slice(0, 1000),
      );
      continue;
    }

    const problems = checkShape(parsed, input.shape);
    if (problems.length === 0) return parsed as Record<string, unknown>;

    lastProblems = problems;
    console.error(
      `[askModel] 시도 ${attempt + 1}: 형식 불일치 (${problems.join(", ")}). 원본:`,
      content.slice(0, 1000),
    );
  }

  // 원인(어떤 키가 왜 어긋났는지)은 서버 로그에만 남긴다.
  // 사용자에게는 모델 응답 형식 같은 내부 사정을 노출하지 않는다.
  console.error(
    `[askModel] 재시도 후에도 형식 불일치로 포기: ${lastProblems.join(", ")}`,
  );

  throw new ModelError("결과를 받지 못했습니다. 다시 시도해 주세요.");
}
