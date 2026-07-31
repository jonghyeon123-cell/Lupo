"use server";

import { createInsforgeServerClient } from "@/app/lib/insforge/server";
import type { LanguageCode } from "@/app/lib/insforge/types";
import { languageNames } from "@/app/lib/languages";
import { GENERATING, ModelError, askModel } from "@/app/lib/model";

// 만든 문제는 /solve/[id] 에서 푼다. 그래서 화면에 넘기는 건 id 하나면 된다.
export async function generateProblem(input: {
  languageCode: LanguageCode;
  conceptIds: string[];
}): Promise<{ id: string | null; error: string | null }> {
  if (!GENERATING.apiKey)
    return { id: null, error: "GENERATING_API_KEY 가 설정되지 않았습니다." };
  if (input.conceptIds.length === 0)
    return { id: null, error: "개념을 하나 이상 선택해 주세요." };

  const insforge = await createInsforgeServerClient();

  // 모델을 부르기 전에 확인한다. 로그인이 끊겼으면 저장할 곳이 없어 헛돈다.
  const { data: userData } = await insforge.auth.getCurrentUser();
  const userId = userData?.user?.id;
  if (!userId) return { id: null, error: "로그인이 필요합니다." };

  // 개념 이름은 클라이언트 입력을 믿지 않고 DB 에서 다시 읽는다.
  const { data: concepts, error: conceptError } = await insforge.database
    .from("concepts")
    .select("id, name_ko, name_en")
    .in("id", input.conceptIds)
    .eq("language_code", input.languageCode);

  if (conceptError) return { id: null, error: "개념을 불러오지 못했습니다." };

  const names = (concepts ?? []).map(
    (c: { name_ko: string; name_en: string }) => `${c.name_ko} (${c.name_en})`,
  );
  if (names.length === 0)
    return { id: null, error: "선택한 개념을 찾지 못했습니다." };

  // 손댄 개념을 기록으로 남긴다. 실패해도 문제 생성은 계속한다.
  // learned 가 아니라 learning 인 이유: 문제를 만든 것만으로 배웠다고 볼 수 없다.
  // 풀지도 않았으니까. learned 로 올리는 건 /learning 의 개념 학습만 한다.
  // 이 값은 /learning 사이드바의 잠금과 진행률에 영향을 주지 않는다.
  await insforge.database.from("user_concepts").upsert(
    input.conceptIds.map((conceptId) => ({
      user_id: userId,
      concept_id: conceptId,
      status: "learning",
    })),
    // ignoreDuplicates 가 핵심이다. 이게 없으면 이미 learned 인 개념을 체크해
    // 문제를 만들 때 learning 으로 덮어써서 사이드바 색이 풀리고 진행률이
    // 떨어진다. 상태는 위로만 올라간다. 이미 줄이 있으면 손대지 않는다.
    { onConflict: "user_id,concept_id", ignoreDuplicates: true },
  );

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
    parsed = await askModel(GENERATING, {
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
    if (error instanceof ModelError) return { id: null, error: error.message };
    throw error;
  }

  const text = (key: string) =>
    typeof parsed[key] === "string" && parsed[key] ? (parsed[key] as string) : null;

  const { data: saved } = await insforge.database
    .from("problems")
    .insert([
      {
        user_id: userId,
        language_code: input.languageCode,
        source: "generated",
        llm_model: GENERATING.model,
        title: text("title") ?? `${language} 연습 문제`,
        statement: text("statement") ?? "",
        input_spec: text("input_spec"),
        output_spec: text("output_spec"),
        starter_code: text("starter_code") ?? "",
      },
    ])
    .select("id")
    .single();

  // 풀이 화면은 저장된 id 로 여니 저장 실패는 곧 생성 실패다.
  const problemId = (saved as { id: string } | null)?.id ?? null;
  if (!problemId)
    return { id: null, error: "문제를 저장하지 못했습니다. 다시 시도해 주세요." };

  await insforge.database.from("problem_concepts").insert(
    input.conceptIds.map((conceptId) => ({
      problem_id: problemId,
      concept_id: conceptId,
      user_id: userId,
    })),
  );

  return { id: problemId, error: null };
}
