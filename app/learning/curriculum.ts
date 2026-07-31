import type { Concept } from "@/app/lib/insforge/types";

// 사이드바가 그리는 상태. 색과 아이콘, 누를 수 있는지가 여기서 갈린다.
export type ConceptState =
  // 이미 배운 개념. 시작 질문에서 "안다"고 고른 것도 포함한다.
  // 순서와 무관하게 언제든 다시 열어 복습할 수 있다.
  | "done"
  // 지금 배울 차례. 미체크 중 가장 앞선 하나뿐이다.
  | "current"
  // 아직 차례가 아니다. 앞을 끝내야 열린다.
  | "locked";

export type SidebarItem = { concept: Concept; state: ConceptState };

// 잠금과 진행률은 learned 만 본다. learning 은 보지 않는다 —
// 문제 생성 페이지에서 개념을 골라 문제를 만들면 그 개념이 learning 이 되는데,
// 그것 때문에 커리큘럼 순서가 앞질러 열리면 안 된다. hello world 도 모르는
// 사람에게 for 문을 열어 주지 않는 게 이 규칙의 목적이다.
//
// conceptsInOrder 는 한 언어의 개념을 sort_order 순으로 받는다. 정렬은 DB 가
// 한다(page.tsx 의 .order("sort_order")). 여기서 다시 정렬하지 않는다.
export function buildCurriculum(
  conceptsInOrder: Concept[],
  learnedIds: Set<string>,
) {
  // 미체크 중 첫 번째. 전부 배웠으면 null 이고 화면은 "다 끝냈다"를 보여준다.
  const currentId =
    conceptsInOrder.find((concept) => !learnedIds.has(concept.id))?.id ?? null;

  const items: SidebarItem[] = conceptsInOrder.map((concept) => ({
    concept,
    state: learnedIds.has(concept.id)
      ? "done"
      : concept.id === currentId
        ? "current"
        : "locked",
  }));

  return {
    items,
    currentId,
    // 진행률은 체크해서 건너뛴 개념도 센다. 전체 22개 중 10개를 안다고 고르면
    // 남은 12개를 분모로 삼지 않고 10/22 에서 시작한다.
    done: items.filter((item) => item.state === "done").length,
    total: items.length,
    // 열어도 되는 개념. 주소창의 ?concept= 을 그대로 믿지 않고 이걸로 거른다.
    openableIds: new Set(
      items.filter((item) => item.state !== "locked").map((item) => item.concept.id),
    ),
  };
}
