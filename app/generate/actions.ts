"use server";

import OpenAI from "openai";

import { createInsforgeServerClient } from "@/app/lib/insforge/server";
import type { LanguageCode } from "@/app/lib/insforge/types";

// DeepSeek 은 OpenAI 호환이라 공식 openai SDK 에 base URL 만 바꿔 쓴다.
const BASE_URL = "https://api.deepseek.com";
// 생성과 채점이 같은 모델을 쓴다. GENERATING_MODEL 로 둘 다 덮어쓴다.
const MODEL = process.env.GENERATING_MODEL ?? "deepseek-v4-pro";

const languageNames: Record<LanguageCode, string> = {
  python: "Python",
  c: "C",
  verilog: "Verilog",
};

export type GeneratedProblem = {
  id: string | null;
  title: string;
  statement: string;
  input_spec: string | null;
  output_spec: string | null;
  starter_code: string;
};

export type GradeResult = {
  passed: boolean;
  output: string;
  feedback: string;
};

// 문제 생성과 채점이 같은 모델을 쓴다. 키와 프롬프트, 기대 스키마만 다르다.
// 실패 사유는 삼키지 않고 한국어 메시지로 바꿔 화면까지 올린다.
class ModelError extends Error {}

// json_object 는 문법만 보장하므로 키와 타입은 받은 뒤에 확인한다.
//   "string"        비어 있지 않은 문자열
//   "string?"       문자열, 빈 값 허용 (출력이 없는 문제의 실행 결과 등)
//   "string | null" 문자열 또는 null
type FieldType = "string" | "string?" | "string | null" | "boolean";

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
async function askModel(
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

export async function generateProblem(input: {
  languageCode: LanguageCode;
  conceptIds: string[];
}): Promise<{ problem: GeneratedProblem | null; error: string | null }> {
  const apiKey = process.env.GENERATING_API_KEY;
  if (!apiKey) return { problem: null, error: "GENERATING_API_KEY 가 설정되지 않았습니다." };
  if (input.conceptIds.length === 0)
    return { problem: null, error: "개념을 하나 이상 선택해 주세요." };

  const insforge = await createInsforgeServerClient();

  // 개념 이름은 클라이언트 입력을 믿지 않고 DB 에서 다시 읽는다.
  const { data: concepts, error: conceptError } = await insforge.database
    .from("concepts")
    .select("id, name_ko, name_en")
    .in("id", input.conceptIds)
    .eq("language_code", input.languageCode);

  if (conceptError) return { problem: null, error: "개념을 불러오지 못했습니다." };

  const names = (concepts ?? []).map(
    (c: { name_ko: string; name_en: string }) => `${c.name_ko} (${c.name_en})`,
  );
  if (names.length === 0)
    return { problem: null, error: "선택한 개념을 찾지 못했습니다." };

  // 학습한 개념을 기록으로 남긴다. 실패해도 문제 생성은 계속한다.
  const { data: userData } = await insforge.auth.getCurrentUser();
  const userId = userData?.user?.id;
  if (userId) {
    await insforge.database.from("user_concepts").upsert(
      input.conceptIds.map((conceptId) => ({
        user_id: userId,
        concept_id: conceptId,
        status: "learned",
        learned_at: new Date().toISOString(),
      })),
      { onConflict: "user_id,concept_id" },
    );
  }

  const language = languageNames[input.languageCode];
  const prompt = [
    `${language} 연습 문제 하나를 만들어라.`,
    `아래 개념만 사용해서 풀 수 있어야 한다: ${names.join(", ")}.`,
    "목록에 없는 문법, 표준 라이브러리, 자료구조는 문제에도 정답에도 등장하면 안 된다.",
    "설명은 한국어로 쓰고, 코드와 식별자는 영문으로 쓴다.",
    "starter_code 는 학습자가 이어서 작성할 뼈대만 담는다. 정답을 담지 않는다.",
    "JSON 으로만 답하라. 키는 title, statement, input_spec, output_spec, starter_code.",
    "입출력이 없는 문제라면 input_spec 과 output_spec 은 null 로 둔다.",
  ].join("\n");

  let parsed: Record<string, unknown>;
  try {
    parsed = await askModel(apiKey, {
      system:
        "너는 코딩 학습 문제 출제자다. 학습자가 배운 개념만 써서 풀 수 있는 문제를 낸다. JSON 으로만 답한다.",
      prompt,
      shape: {
        title: "string",
        statement: "string",
        input_spec: "string | null",
        output_spec: "string | null",
        starter_code: "string",
      },
    });
  } catch (error) {
    if (error instanceof ModelError) return { problem: null, error: error.message };
    throw error;
  }

  const text = (key: string) =>
    typeof parsed[key] === "string" && parsed[key] ? (parsed[key] as string) : null;

  const problem = {
    title: text("title") ?? `${language} 연습 문제`,
    statement: text("statement") ?? "",
    input_spec: text("input_spec"),
    output_spec: text("output_spec"),
    starter_code: text("starter_code") ?? "",
  };

  // 저장에 실패해도 만든 문제는 화면에 보여준다. id 가 없으면 채점 기록만 남지 않는다.
  let problemId: string | null = null;
  if (userId) {
    const { data: saved } = await insforge.database
      .from("problems")
      .insert([
        {
          user_id: userId,
          language_code: input.languageCode,
          source: "generated",
          llm_model: MODEL,
          ...problem,
        },
      ])
      .select("id")
      .single();

    problemId = (saved as { id: string } | null)?.id ?? null;

    if (problemId) {
      await insforge.database.from("problem_concepts").insert(
        input.conceptIds.map((conceptId) => ({
          problem_id: problemId,
          concept_id: conceptId,
          user_id: userId,
        })),
      );
    }
  }

  return { problem: { id: problemId, ...problem }, error: null };
}

export async function gradeSolution(input: {
  problemId: string | null;
  languageCode: LanguageCode;
  title: string;
  statement: string;
  code: string;
}): Promise<{ result: GradeResult | null; error: string | null }> {
  const apiKey = process.env.GRADING_API_KEY;
  if (!apiKey)
    return { result: null, error: "GRADING_API_KEY 가 설정되지 않았습니다." };
  if (!input.code.trim())
    return { result: null, error: "채점할 코드가 비어 있습니다." };

  const language = languageNames[input.languageCode];

  let parsed: Record<string, unknown>;
  try {
    parsed = await askModel(apiKey, {
      system:
        "너는 코딩 학습 채점자다. 코드를 읽고 문제를 푸는지 판단한다. JSON 으로만 답한다.",
      prompt: [
        `언어: ${language}`,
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
  const insforge = await createInsforgeServerClient();
  const { data: userData } = await insforge.auth.getCurrentUser();
  const userId = userData?.user?.id;

  if (userId) {
    await insforge.database.from("submissions").insert([
      {
        user_id: userId,
        problem_id: input.problemId,
        language_code: input.languageCode,
        code: input.code,
        status: result.passed ? "solved" : "failed",
        feedback: result.feedback,
      },
    ]);
  }

  return { result, error: null };
}
