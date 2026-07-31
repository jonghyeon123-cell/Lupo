"use server";

import { revalidatePath } from "next/cache";

import { createInsforgeServerClient } from "@/app/lib/insforge/server";
import type { Concept } from "@/app/lib/insforge/types";
import { isLanguageCode } from "@/app/lib/languages";
import { buildCurriculum } from "./curriculum";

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
  const insforge = await createInsforgeServerClient();
  const { data: userData } = await insforge.auth.getCurrentUser();
  const userId = userData?.user?.id;
  if (!userId) return;

  const { data: conceptRows } = await insforge.database
    .from("concepts")
    .select("*")
    .eq("id", conceptId)
    .limit(1);

  const concept = (conceptRows as Concept[] | null)?.[0];
  if (!concept) return;

  const [{ data: siblingRows }, { data: learnedRows }] = await Promise.all([
    insforge.database
      .from("concepts")
      .select("*")
      .eq("language_code", concept.language_code)
      .order("sort_order"),
    insforge.database
      .from("user_concepts")
      .select("concept_id")
      .eq("status", "learned"),
  ]);

  const learnedIds = new Set(
    ((learnedRows ?? []) as { concept_id: string }[]).map(
      (row) => row.concept_id,
    ),
  );

  // 이미 끝낸 개념이면 아무것도 하지 않는다. 상태는 위로만 올라가고, 복습해도
  // learned_at 을 새로 찍지 않는다.
  if (learnedIds.has(concept.id)) return;

  // (1) 지금 열려 있는 개념인가. 잠긴 개념을 넣어 21번을 바로 learned 로 만드는
  // 것을 막는다. 화면과 같은 함수를 쓴다 — 규칙이 갈라지면 한쪽만 고쳐진다.
  const { openableIds } = buildCurriculum(
    (siblingRows ?? []) as Concept[],
    learnedIds,
  );
  if (!openableIds.has(concept.id)) return;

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
