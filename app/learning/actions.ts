"use server";

import { revalidatePath } from "next/cache";

import { gradeCode, type Grade } from "@/app/lib/grade";
import { createInsforgeServerClient } from "@/app/lib/insforge/server";
import type { LearningMessage } from "@/app/lib/insforge/types";
import { isLanguageCode, languageLabel } from "@/app/lib/languages";
import { GENERATING, GRADING, ModelError, askModel } from "@/app/lib/model";
import { loadConceptAccess, overRateLimit, usableConceptNames } from "./access";
import { groupByProblem, readPayload, type Exercise } from "./exercise";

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

  // "문제 하나 더" 는 대화를 거치지 않고 바로 모델을 부른다. 버튼을 연달아
  // 누르는 것을 여기서 막는다.
  if (await overRateLimit(insforge))
    return { error: "잠시 후 다시 시도해 주세요." };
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

// 한 번에 채점할 수 있는 코드 길이. 모델 입력 비용이 길이에 비례한다.
const MAX_CODE = 20_000;

type ExerciseRow = Pick<LearningMessage, "id" | "concept_id" | "payload">;

// 연습 문제가 담긴 줄을 id 로 읽는다. 채점과 저장이 같이 쓴다.
//
// 문제 본문을 클라이언트에서 받지 않는 것이 요점이다. 서버 액션은 그 자체로 열린
// 엔드포인트라, 본문을 그대로 믿으면 아무 글이나 채점기에 넣어 모델을 부리거나
// 남의 이름으로 학습 기록을 채울 수 있다. RLS 가 본인 줄만 돌려주므로 남의
// messageId 로는 아무것도 읽히지 않고, 문제 줄이 아니면 여기서 null 이 된다.
async function loadExercise(
  insforge: Awaited<ReturnType<typeof createInsforgeServerClient>>,
  messageId: string,
): Promise<{ row: ExerciseRow; problem: Exercise } | null> {
  const { data } = await insforge.database
    .from("learning_messages")
    .select("id, concept_id, payload")
    .eq("id", messageId)
    .limit(1);

  const row = (data as ExerciseRow[] | null)?.[0];
  const problem = row ? readPayload(row.payload).problem : undefined;

  return row && problem ? { row, problem } : null;
}

// 대화 속 연습 문제를 채점한다. 상자 안의 채점 버튼이 부른다.
//
// /solve 의 채점과 프롬프트를 공유하되(app/lib/grade.ts) 문제를 읽는 곳이 다르다.
// /solve 는 problems 표를, 여기는 learning_messages 의 payload 를 읽는다.
export async function gradeExercise(input: {
  // 문제가 담긴 줄의 id. 채점 결과가 이 줄에 묶여 상자 안에 다시 들어간다.
  messageId: string;
  code: string;
}): Promise<{ grade: Grade | null; error: string | null }> {
  if (!GRADING.apiKey)
    return { grade: null, error: "GRADING_API_KEY 가 설정되지 않았습니다." };
  if (!input.code.trim())
    return { grade: null, error: "채점할 코드가 비어 있습니다." };
  if (input.code.length > MAX_CODE)
    return { grade: null, error: `코드가 너무 깁니다(${MAX_CODE}자까지).` };

  const insforge = await createInsforgeServerClient();
  const { data: userData } = await insforge.auth.getCurrentUser();
  const userId = userData?.user?.id;
  if (!userId) return { grade: null, error: "로그인이 필요합니다." };

  const found = await loadExercise(insforge, input.messageId);
  if (!found) return { grade: null, error: "문제를 찾지 못했습니다." };
  const { row, problem } = found;

  if (await overRateLimit(insforge))
    return { grade: null, error: "잠시 후 다시 시도해 주세요." };

  // 언어는 개념에서 읽는다. 문제 payload 에는 담지 않았다 — 같은 값을 두 곳에
  // 두면 갈라진다.
  const { data: conceptRows } = await insforge.database
    .from("concepts")
    .select("language_code")
    .eq("id", row.concept_id)
    .limit(1);

  const languageCode = (conceptRows as { language_code: string }[] | null)?.[0]
    ?.language_code;
  if (!languageCode) return { grade: null, error: "개념을 찾지 못했습니다." };

  let grade: Grade;
  try {
    grade = await gradeCode({
      language: languageLabel(languageCode),
      title: problem.title,
      // 입출력 조건도 넘긴다. 없으면 채점자가 출력 형식을 제멋대로 가정한다.
      statement: [
        problem.statement,
        problem.input_spec ? `입력: ${problem.input_spec}` : "",
        problem.output_spec ? `출력: ${problem.output_spec}` : "",
      ]
        .filter(Boolean)
        .join("\n\n"),
      code: input.code,
    });
  } catch (error) {
    if (error instanceof ModelError) return { grade: null, error: error.message };
    throw error;
  }

  // 두 줄로 쌓는다. 표가 append-only 라 문제 줄에 결과를 덧붙일 수 없다.
  // 두 줄 모두 problemMessageId 를 들고 있어 새로고침해도 그 상자로 돌아간다.
  // 글은 비운다 — 화면이 payload 를 보고 그리고, 대화 이력에도 섞이지 않는다.
  // 저장 실패는 채점 결과를 막지 않는다. 이번 화면에서는 결과가 보이고,
  // 새로고침하면 사라진다 — 다시 채점하면 된다.
  await insforge.database.from("learning_messages").insert([
    {
      user_id: userId,
      concept_id: row.concept_id,
      role: "user",
      content: "",
      payload: { code: input.code, problemMessageId: row.id },
    },
    {
      user_id: userId,
      concept_id: row.concept_id,
      role: "tutor",
      content: "",
      payload: { grade, problemMessageId: row.id },
    },
  ]);

  revalidatePath("/learning");
  return { grade, error: null };
}

// 대화 속 연습 문제를 학습 기록으로 옮겨 담는다. 상자 안의 저장 버튼이 부른다.
//
// 자동으로 저장하지 않는 것이 설계다 — 대화하다 만든 문제가 전부 기록에 쌓이면
// 기록이 쓰레기통이 된다. 남길 것을 사용자가 고른다.
//
// 모델을 부르지 않으므로 횟수 제한을 걸지 않는다. 대신 이미 저장한 문제면 새로
// 만들지 않고 있는 id 를 돌려준다.
export async function saveProblem(
  messageId: string,
): Promise<{ problemId: string | null; error: string | null }> {
  const insforge = await createInsforgeServerClient();
  const { data: userData } = await insforge.auth.getCurrentUser();
  const userId = userData?.user?.id;
  if (!userId) return { problemId: null, error: "로그인이 필요합니다." };

  const found = await loadExercise(insforge, messageId);
  if (!found) return { problemId: null, error: "문제를 찾지 못했습니다." };
  const { row, problem } = found;

  // 이 개념의 줄을 한 번 읽어 이미 저장했는지 본다. 두 번 저장되면 학습 기록에
  // 같은 문제가 두 개 남는다 — 화면이 버튼을 감추지만 탭이 두 개일 수 있다.
  // payload 안을 조건으로 걸지 않고 개념 하나 분량을 읽어 화면과 같은 함수로
  // 훑는다. 대화 한 개 분량이라 크지 않고, 묶는 규칙이 갈라지지 않는다.
  const { data: siblingRows } = await insforge.database
    .from("learning_messages")
    .select("id, payload")
    .eq("concept_id", row.concept_id);

  const already = groupByProblem(
    (siblingRows ?? []) as { id: string; payload: unknown }[],
  ).get(row.id)?.savedProblemId;

  if (already) return { problemId: already, error: null };

  // 난이도와 언어는 개념에서 읽는다. 문제 payload 에는 담지 않았다.
  const { data: conceptRows } = await insforge.database
    .from("concepts")
    .select("language_code, difficulty")
    .eq("id", row.concept_id)
    .limit(1);

  const concept = (
    conceptRows as { language_code: string; difficulty: number }[] | null
  )?.[0];
  if (!concept) return { problemId: null, error: "개념을 찾지 못했습니다." };

  // 칸 모양을 problems 에 맞춰 만들어 뒀으므로 그대로 옮겨 담는다. source 는
  // generated 다 — AI 가 만든 문제이고, 만든 키도 GENERATING 이다.
  const { data: saved } = await insforge.database
    .from("problems")
    .insert([
      {
        user_id: userId,
        language_code: concept.language_code,
        source: "generated",
        llm_model: GENERATING.model,
        title: problem.title,
        statement: problem.statement,
        input_spec: problem.input_spec,
        output_spec: problem.output_spec,
        starter_code: problem.starter_code,
        difficulty: concept.difficulty,
      },
    ])
    .select("id")
    .single();

  const problemId = (saved as { id: string } | null)?.id ?? null;
  if (!problemId)
    return { problemId: null, error: "저장하지 못했습니다. 다시 시도해 주세요." };

  // 어느 개념의 문제인지 남긴다. /record 의 개념별 묶음이 이걸 본다.
  await insforge.database
    .from("problem_concepts")
    .insert([
      { problem_id: problemId, concept_id: row.concept_id, user_id: userId },
    ]);

  // 저장했다는 표시. 표가 append-only 라 문제 줄을 고칠 수 없어 새 줄로 남긴다.
  // 이 줄이 있으면 화면이 저장 버튼 대신 "다시 풀기" 링크를 띄운다.
  await insforge.database.from("learning_messages").insert([
    {
      user_id: userId,
      concept_id: row.concept_id,
      role: "tutor",
      content: "",
      payload: { savedProblemId: problemId, problemMessageId: row.id },
    },
  ]);

  revalidatePath("/learning");
  // 목록을 보여주는 두 곳도 비운다. 저장하고 학습 기록으로 건너갔을 때 방금
  // 저장한 문제가 없으면 저장이 안 된 것처럼 보인다.
  revalidatePath("/record");
  revalidatePath("/generate");

  return { problemId, error: null };
}
