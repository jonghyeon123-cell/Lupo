import { createInsforgeServerClient } from "@/app/lib/insforge/server";
import type { Concept } from "@/app/lib/insforge/types";
import { buildCurriculum } from "./curriculum";

// 개념을 다루는 모든 입구가 같은 것을 확인해야 한다: 로그인했는가, 그 개념이
// 있는가, 지금 열려 있는가. 라우트 핸들러와 서버 액션 여러 곳이 열린
// 엔드포인트라 화면에 버튼이 보이는지와 무관하게 호출될 수 있다.
//
// 이 조회를 각자 베껴 두면 잠금 규칙이 갈라지고 한쪽만 고쳐진다. 그래서 한 곳에
// 둔다. 실패 방식은 부르는 쪽이 정한다 — 라우트는 HTTP 상태를, 서버 액션은
// 조용한 반환을 쓰기 때문에 여기서 던지지 않는다.
export type ConceptAccess = {
  insforge: Awaited<ReturnType<typeof createInsforgeServerClient>>;
  userId: string;
  concept: Concept;
  // 같은 언어의 개념 전부, sort_order 순.
  siblings: Concept[];
  learnedIds: Set<string>;
  // 지금 열려 있는가. 미체크 중 맨 앞이거나 이미 끝낸(복습) 개념이면 참이다.
  openable: boolean;
  // 이미 끝낸 개념인가. 복습이면 끝맺기를 시키지 않는다.
  review: boolean;
};

export async function loadConceptAccess(
  conceptId: string,
): Promise<ConceptAccess | null> {
  const insforge = await createInsforgeServerClient();
  const { data: userData } = await insforge.auth.getCurrentUser();
  const userId = userData?.user?.id;
  if (!userId) return null;

  const { data: conceptRows } = await insforge.database
    .from("concepts")
    .select("*")
    .eq("id", conceptId)
    .limit(1);

  const concept = (conceptRows as Concept[] | null)?.[0];
  if (!concept) return null;

  const [{ data: siblingRows }, { data: learnedRows }] = await Promise.all([
    insforge.database
      .from("concepts")
      .select("*")
      .eq("language_code", concept.language_code)
      .order("sort_order"),
    // 잠금은 learned 만 본다. learning(문제만 만들어 본 개념)은 자물쇠를
    // 건드리지 않는다.
    insforge.database
      .from("user_concepts")
      .select("concept_id")
      .eq("status", "learned"),
  ]);

  const siblings = (siblingRows ?? []) as Concept[];
  const learnedIds = new Set(
    ((learnedRows ?? []) as { concept_id: string }[]).map(
      (row) => row.concept_id,
    ),
  );

  const { openableIds } = buildCurriculum(siblings, learnedIds);

  return {
    insforge,
    userId,
    concept,
    siblings,
    learnedIds,
    openable: openableIds.has(concept.id),
    review: learnedIds.has(concept.id),
  };
}

// 연습 문제에 쓸 수 있는 개념 이름. 학습자가 아직 안 배운 문법이 문제에
// 나오면 안 되므로, 배운 것 + 지금 배우는 것만 넘긴다.
export function usableConceptNames(access: ConceptAccess): string[] {
  return access.siblings
    .filter(
      (row) =>
        row.id === access.concept.id ||
        (row.sort_order < access.concept.sort_order &&
          access.learnedIds.has(row.id)),
    )
    .map((row) => row.name_ko);
}
