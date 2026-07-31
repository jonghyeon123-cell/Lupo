"use server";

import { revalidatePath } from "next/cache";

import { createInsforgeServerClient } from "@/app/lib/insforge/server";
import { isLanguageCode, languageLabel } from "@/app/lib/languages";
import { GENERATING, ModelError, askModel } from "@/app/lib/model";
import { loadConceptAccess, usableConceptNames } from "./access";
import type { Exercise } from "./exercise";

// 시작 질문의 답을 받는다. 언어마다 한 번만 뜨고, 여기서 고른 개념은 가르치지
// 않고 건너뛴다. 아무것도 안 고르면 그 언어를 처음 만지는 사람으로 본다.
export async function completeOnboarding(formData: FormData) {
  const lang = formData.get("lang");
  if (typeof lang !== "string" || !isLanguageCode(lang)) return;

  const insforge = await createInsforgeServerClient();
  const { data: userData } = await insforge.auth.getCurrentUser();
  const userId = userData?.user?.id;
  if (!userId) return;

  const picked = formData.getAll("concept").map(String);

  // 폼 값은 그대로 믿지 않는다. 고른 id 가 정말 이 언어의 개념인지 DB 에서 다시
  // 확인하고, 통과한 것만 쓴다. 문제 생성 액션도 같은 방식이다.
  if (picked.length > 0) {
    const { data: concepts } = await insforge.database
      .from("concepts")
      .select("id")
      .in("id", picked)
      .eq("language_code", lang);

    const verified = ((concepts ?? []) as { id: string }[]).map((c) => c.id);

    // 여기서는 learned 로 올린다. 시작 질문은 "이미 배웠다"는 답이기 때문이다.
    // ignoreDuplicates 를 쓰지 않는다 — 기존 줄이 learning 이면 learned 로
    // 올려야 한다. 상태를 위로 올리는 건 이 액션과 개념 학습 완료뿐이다.
    if (verified.length > 0)
      await insforge.database.from("user_concepts").upsert(
        verified.map((conceptId) => ({
          user_id: userId,
          concept_id: conceptId,
          status: "learned",
          learned_at: new Date().toISOString(),
        })),
        { onConflict: "user_id,concept_id" },
      );
  }

  // 이 언어는 다시 묻지 않는다는 표시. 이 줄이 없으면 "아는 게 없다고 답한
  // 사람" 과 "아직 안 물어본 사람" 이 구분되지 않아 들어올 때마다 다시 묻는다.
  // ponytail: 읽고 고쳐 쓰기다. 한 사람이 같은 언어를 동시에 두 번 시작하는
  // 경우는 없어 그냥 둔다. 문제가 되면 array_append 를 쓰는 rpc 로 바꾼다.
  const { data: profile } = await insforge.database
    .from("users")
    .select("onboarded_languages")
    .limit(1);

  const already = (
    (profile as { onboarded_languages: string[] }[] | null)?.[0]
      ?.onboarded_languages ?? []
  );

  if (!already.includes(lang))
    await insforge.database
      .from("users")
      .update({ onboarded_languages: [...already, lang] })
      .eq("id", userId);

  revalidatePath("/learning");
}

// 개념 학습을 끝냈다고 표시한다. 튜터가 끝맺기 표식을 보내면 화면에 버튼이 뜨고,
// 사용자가 그 버튼을 누르면 여기로 온다.
//
// 서버 액션은 그 자체로 열린 엔드포인트다. 화면에 버튼이 보이는지와 무관하게
// 누구든 개념 id 를 넣어 부를 수 있다. 그리고 이 함수는 잠금을 푸는 값을 쓴다 —
// 잠금이 learned 기준이므로, 아무 개념이나 learned 로 찍을 수 있으면 커리큘럼
// 순서 자체가 무의미해진다. 그래서 두 가지를 서버에서 다시 확인한다.
export async function completeConcept(conceptId: string) {
  const access = await loadConceptAccess(conceptId);
  if (!access) return;

  const { insforge, userId, concept } = access;

  // 이미 끝낸 개념이면 아무것도 하지 않는다. 상태는 위로만 올라가고, 복습해도
  // learned_at 을 새로 찍지 않는다.
  if (access.review) return;

  // (1) 지금 열려 있는 개념인가. 잠긴 개념을 넣어 21번을 바로 learned 로 만드는
  // 것을 막는다.
  if (!access.openable) return;

  // (2) 이 개념으로 대화한 적이 있는가. 열어 보지도 않은 개념을 끝냈다고
  // 찍는 것을 막는다.
  // ponytail: 표식이 실제로 왔는지(payload.complete)까지 요구하지는 않는다.
  // 스트림이 표식 전에 끊기면 사용자가 끝낼 방법이 없어지는데, 막아서 얻는 것은
  // "대화를 더 해서 표식을 받는" 수고뿐이다. 여기까지가 균형이라고 봤다.
  const { data: talked } = await insforge.database
    .from("learning_messages")
    .select("id")
    .eq("concept_id", concept.id)
    .eq("role", "tutor")
    .limit(1);

  if ((talked ?? []).length === 0) return;

  await insforge.database.from("user_concepts").upsert(
    [
      {
        user_id: userId,
        concept_id: concept.id,
        status: "learned",
        learned_at: new Date().toISOString(),
      },
    ],
    { onConflict: "user_id,concept_id" },
  );

  revalidatePath("/learning");
}

// 연습 문제를 만들어 대화에 끼워 넣는다. 튜터가 EXERCISE 표식을 보내면 화면이
// 이걸 부른다. 사용자가 "문제 하나 더" 를 눌러도 여기로 온다.
//
// 문제 생성과 채점은 DeepSeek 을 쓴다(GENERATING_API_KEY / GRADING_API_KEY).
// 튜터 대화만 OpenAI 다. 셋이 한 페이지에서 같이 돈다.
export async function createExercise(
  conceptId: string,
): Promise<{ error: string | null }> {
  if (!GENERATING.apiKey)
    return { error: "GENERATING_API_KEY 가 설정되지 않았습니다." };

  const access = await loadConceptAccess(conceptId);
  if (!access) return { error: "개념을 찾지 못했습니다." };
  if (!access.openable) return { error: "아직 열리지 않은 개념입니다." };

  const { insforge, userId, concept } = access;
  const language = languageLabel(concept.language_code);
  const usable = usableConceptNames(access);

  // Verilog 는 테스트벤치가 없으면 vvp 가 실행할 것이 없어 출력이 한 글자도
  // 안 나온다. 개념 7번(테스트벤치와 시뮬레이션)을 아직 안 배웠으면 학습자가
  // 벤치를 쓸 수 없으므로 문제 쪽에서 완성해 줘야 한다.
  // 별도 분기가 아니라 "배운 개념만 쓴다" 규칙에서 그대로 따라 나온다.
  const needsBench =
    concept.language_code === "verilog" &&
    !access.siblings.some(
      (row) => row.slug === "testbench" && access.learnedIds.has(row.id),
    );

  let parsed: Record<string, unknown>;
  try {
    parsed = await askModel(GENERATING, {
      system:
        "너는 코딩 학습 문제 출제자다. 학습자가 배운 개념만 써서 풀 수 있는 문제를 낸다. JSON 으로만 답한다.",
      prompt: [
        `${language} 연습 문제 하나를 만들어라.`,
        `지금 배우는 개념은 "${concept.name_ko}" 다. 이 개념을 쓰지 않고는 풀 수 없어야 한다.`,
        `아래 개념만 사용해서 풀 수 있어야 한다: ${usable.join(", ")}.`,
        "목록에 없는 문법, 표준 라이브러리, 자료구조는 문제에도 정답에도 등장하면 안 된다.",
        `난이도는 ${concept.difficulty} 단계(1~4)에 맞춘다. 한 자리에서 풀 수 있는 크기로 낸다.`,
        "설명은 한국어로 쓰고, 코드와 식별자는 영문으로 쓴다.",
        "starter_code 는 학습자가 이어서 작성할 뼈대만 담는다. 정답을 담지 않는다.",
        needsBench
          ? "학습자는 아직 테스트벤치를 배우지 않았다. starter_code 에 테스트벤치와 $display, $finish 를 완성해서 넣고, 학습자가 채울 자리는 모듈 본문만 비워 둬라. 벤치 위에 '// 이 아래 테스트벤치는 건드리지 마세요 (나중에 배웁니다)' 주석을 달아라."
          : "",
        "JSON 으로만 답하라. 키는 title, statement, input_spec, output_spec, starter_code.",
        "입출력이 없는 문제라면 input_spec 과 output_spec 은 null 로 둔다.",
      ]
        .filter(Boolean)
        .join("\n"),
      shape: {
        title: "string",
        statement: "string",
        input_spec: "string | null",
        output_spec: "string | null",
        starter_code: "string",
      },
    });
  } catch (error) {
    if (error instanceof ModelError) return { error: error.message };
    throw error;
  }

  const text = (key: string) =>
    typeof parsed[key] === "string" && parsed[key]
      ? (parsed[key] as string)
      : null;

  const problem: Exercise = {
    title: text("title") ?? `${concept.name_ko} 연습`,
    statement: text("statement") ?? "",
    input_spec: text("input_spec"),
    output_spec: text("output_spec"),
    starter_code: text("starter_code") ?? "",
  };

  const { error } = await insforge.database.from("learning_messages").insert([
    {
      user_id: userId,
      concept_id: concept.id,
      role: "tutor",
      // 글은 비운다. 화면이 payload.problem 을 보고 상자를 그린다.
      content: "",
      payload: { problem },
    },
  ]);

  if (error) return { error: "문제를 저장하지 못했습니다." };

  revalidatePath("/learning");
  return { error: null };
}
