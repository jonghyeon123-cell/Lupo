import OpenAI from "openai";

// 문제 생성(app/generate/actions.ts), 채점(app/solve/actions.ts), 언어 학습이
// 이 파일을 거쳐 모델을 부른다. 공급자가 둘(DeepSeek, OpenAI)이라 base URL 과
// 모델, 파라미터를 한 묶음으로 묶어 넘긴다.
// 서버 액션과 라우트 핸들러에서만 들여온다. 클라이언트로 새면 키가 번들에 들어간다.

// 부를 곳 한 군데의 설정 묶음. 키가 없으면 apiKey 가 빈 문자열이 되므로
// 부르는 쪽에서 먼저 확인하고 안내 문구를 낸다.
export type Provider = {
  // 잔액 부족 안내에 쓰는 사람 읽는 이름.
  label: string;
  baseURL: string;
  model: string;
  apiKey: string;
  maxTokens: number;
  // 값이 있으면 OpenAI 추론 모델로 본다. 그 계열은 max_tokens 를 거부하고
  // max_completion_tokens 를 받으며, 그 한도에 추론 토큰이 함께 계산된다.
  // 두 차이가 항상 같이 오므로 칸 하나로 가른다.
  reasoningEffort?: "low" | "medium" | "high";
};

// DeepSeek 은 OpenAI 호환이라 공식 openai SDK 에 base URL 만 바꿔 쓴다.
// 생성과 채점이 같은 모델을 쓴다. GENERATING_MODEL 로 둘 다 덮어쓴다.
const deepseek = {
  label: "DeepSeek",
  baseURL: "https://api.deepseek.com",
  model: process.env.GENERATING_MODEL ?? "deepseek-v4-pro",
  maxTokens: 8000,
};

export const GENERATING: Provider = {
  ...deepseek,
  apiKey: process.env.GENERATING_API_KEY ?? "",
};

export const GRADING: Provider = {
  ...deepseek,
  apiKey: process.env.GRADING_API_KEY ?? "",
};

// 언어 학습(/learning)의 튜터 대화용. 한도를 넉넉히 두는 건 추론 토큰이 이
// 한도를 같이 먹기 때문이다. 빡빡하게 잡으면 추론에 다 쓰고 본문이 빈 채로
// finish_reason 이 length 로 돌아온다.
export const LEARNING: Provider = {
  label: "OpenAI",
  baseURL: "https://api.openai.com/v1",
  model: "gpt-5.6-luna",
  apiKey: process.env.LEARNING_API_KEY ?? "",
  maxTokens: 32000,
  reasoningEffort: "medium",
};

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

// 모델 호출 실패를 사용자에게 보여줄 한국어로 바꾼다. JSON 경로와 스트리밍
// 경로가 같은 실패를 겪으므로 한 곳에 둔다. 항상 던지므로 반환 타입이 never 다.
function toModelError(error: unknown, provider: Provider): never {
  if (error instanceof OpenAI.APIConnectionError)
    throw new ModelError("모델 서버에 연결하지 못했습니다.");
  if (error instanceof OpenAI.APIError) {
    if (error.status === 401) throw new ModelError("API 키가 유효하지 않습니다.");
    // DeepSeek 은 잔액 부족을 402 로 주고, OpenAI 는 429 에 insufficient_quota
    // 를 실어 준다. 코드를 안 보면 잔액 문제가 "요청이 몰렸습니다" 로 나가서
    // 사용자가 영원히 재시도한다.
    if (error.status === 402 || error.code === "insufficient_quota")
      throw new ModelError(
        `잔액이 부족합니다. ${provider.label} 계정을 확인해 주세요.`,
      );
    if (error.status === 429)
      throw new ModelError("요청이 몰렸습니다. 잠시 후 다시 시도해 주세요.");
    throw new ModelError(`모델 호출에 실패했습니다. (${error.status})`);
  }
  throw error;
}

// 공급자별 파라미터 차이. OpenAI 추론 모델은 max_tokens 를 거부한다.
function limitParams(provider: Provider) {
  return provider.reasoningEffort
    ? {
        max_completion_tokens: provider.maxTokens,
        reasoning_effort: provider.reasoningEffort,
      }
    : { max_tokens: provider.maxTokens };
}

async function callModel(
  client: OpenAI,
  provider: Provider,
  system: string,
  prompt: string,
): Promise<string> {
  let completion;
  try {
    completion = await client.chat.completions.create({
      model: provider.model,
      ...limitParams(provider),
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
    toModelError(error, provider);
  }

  const choice = completion.choices[0];
  if (choice?.finish_reason === "length")
    throw new ModelError("응답이 너무 길어 잘렸습니다. 개념 수를 줄여 보세요.");

  const content = choice?.message?.content;
  if (!content) throw new ModelError("응답이 비어 있습니다.");

  return content;
}

// 튜터 대화용. askModel 과 갈라지는 이유: askModel 은 답을 통째로 받아 JSON 인지
// 검사하고 틀리면 다시 부른다. 글자가 조금씩 오는 방식에서는 다 오기 전까지
// JSON 여부를 알 수 없어 그 구조를 쓸 수 없다. 대화는 검사할 칸이 없으니
// 검사 없는 길을 따로 낸다.
//
// 글 조각을 그대로 흘려보낸다. HTTP 응답으로 감싸는 일은 부르는 쪽이 한다.
export type ChatTurn = {
  role: "system" | "user" | "assistant";
  content: string;
};

export async function* streamModel(
  provider: Provider,
  messages: ChatTurn[],
): AsyncGenerator<string> {
  const client = new OpenAI({
    apiKey: provider.apiKey,
    baseURL: provider.baseURL,
  });

  let stream;
  try {
    stream = await client.chat.completions.create({
      model: provider.model,
      ...limitParams(provider),
      stream: true,
      messages,
    });
  } catch (error) {
    toModelError(error, provider);
  }

  // ponytail: 여기서 터지면 이미 첫 바이트가 나갔을 수 있어 HTTP 상태를 못
  // 바꾼다. 부르는 쪽이 스트림을 닫고, 사용자는 답이 중간에 끊긴 것으로 본다.
  // 끊긴 자리까지는 저장되므로 다시 물어보면 이어갈 수 있다.
  for await (const chunk of stream) {
    const delta = chunk.choices[0]?.delta?.content;
    if (delta) yield delta;
  }
}

// 두 호출부가 같은 재시도가 필요하므로 여기 한 곳에 둔다.
// 형식이 어긋나면 원본을 로그로 남기고 보정 지시를 붙여 한 번만 더 부른다.
export async function askModel(
  provider: Provider,
  input: { system: string; prompt: string; shape: Record<string, FieldType> },
): Promise<Record<string, unknown>> {
  const client = new OpenAI({
    apiKey: provider.apiKey,
    baseURL: provider.baseURL,
  });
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

    const content = await callModel(client, provider, input.system, prompt);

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
