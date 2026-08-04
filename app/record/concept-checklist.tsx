import { ConceptSidebar } from "@/app/learning/concept-sidebar";
import { buildCurriculum } from "@/app/learning/curriculum";
import {
  createInsforgeServerClient,
  getCurrentUser,
} from "@/app/lib/insforge/server";
import type { Concept, LanguageCode } from "@/app/lib/insforge/types";
import { languageNames } from "@/app/lib/languages";

// 언어별 개념 체크리스트. 상태를 들고 있지 않아 서버 컴포넌트다.
//
// 잠금·진행률 계산은 buildCurriculum 하나만 쓴다. 여기서 다시 세면 학습 화면의
// 사이드바와 숫자가 갈라지고, 한쪽만 고쳐진다. 그리는 것도 ConceptSidebar 를
// 그대로 쓴다 — 아이콘·보조기기용 글·잠긴 개념 대비가 이미 거기서 맞춰져 있다.
//
// 개념은 전부 그리고 잘라 보이는 것은 각 칸의 스크롤이 맡는다. 그래서 여기에
// 몇 개까지 보여줄지를 정하는 자리가 없다.
export async function ConceptChecklist({
  // 주면 그 언어만, 안 주면 전부. 부르는 쪽의 ?lang= 필터를 그대로 따른다.
  languageCode,
}: {
  languageCode?: LanguageCode;
}) {
  const user = await getCurrentUser();
  if (!user) return null;

  const insforge = await createInsforgeServerClient();

  let conceptQuery = insforge.database.from("concepts").select("*");
  if (languageCode) conceptQuery = conceptQuery.eq("language_code", languageCode);

  const [conceptRows, learnedRows] = await Promise.all([
    // 언어를 섞어 읽어도 sort_order 하나로 정렬하면 된다. 뒤에서 언어로 나눌 때
    // 각 언어 안의 앞뒤 순서는 그대로 남는다. 언어별로 따로 읽으면 왕복이
    // 세 번이 된다.
    conceptQuery.order("sort_order"),
    // 진행률은 learned 만 센다. learning(문제만 만들어 본 개념)까지 세면 학습
    // 화면의 진행률과 어긋난다.
    // RLS 가 본인 행만 돌려주지만 user_id 를 명시한다. 정책 하나가 잘못됐을 때
    // 남의 기록이 새지 않고, user_concepts 의 PK 가 (user_id, concept_id) 라
    // 인덱스도 그대로 탄다.
    insforge.database
      .from("user_concepts")
      .select("concept_id")
      .eq("user_id", user.id)
      .eq("status", "learned"),
  ]);

  const concepts = (conceptRows.data ?? []) as Concept[];
  const learnedIds = new Set(
    ((learnedRows.data ?? []) as { concept_id: string }[]).map(
      (row) => row.concept_id,
    ),
  );

  // 언어 순서는 languageNames 의 순서를 따른다. 조회 결과 순서에 맡기면 새로
  // 고칠 때마다 칸 순서가 달라져 고장처럼 보인다.
  const groups = (Object.keys(languageNames) as LanguageCode[])
    .filter((code) => !languageCode || code === languageCode)
    .map((code) => ({
      code,
      ...buildCurriculum(
        concepts.filter((concept) => concept.language_code === code),
        learnedIds,
      ),
    }))
    .filter((group) => group.total > 0);

  if (groups.length === 0)
    return (
      <p className="text-sm leading-relaxed text-text-muted">
        아직 준비된 개념이 없습니다.
      </p>
    );

  return (
    // 사이드바와 같은 폭의 칸으로 나눈다. 56rem 을 한 줄이 다 쓰면 알약이 화면을
    // 가로지르고 이름 옆이 텅 빈다.
    <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-3">
      {groups.map(({ code, items, done, total }) => (
        <div key={code}>
          <h3 className="mb-4 text-sm font-semibold text-text-brand">
            {languageNames[code]}
          </h3>
          <ConceptSidebar
            items={items}
            done={done}
            total={total}
            language={code}
            // 기록 화면에는 보고 있는 개념이 없다. 여기서 무엇을 고르는 게
            // 아니라 눌러서 학습 화면으로 넘어간다.
            selectedId={null}
            name={languageNames[code]}
            // 언어마다 자기 칸 안에서 내린다. 개념이 스물두 개여도 이 구역의
            // 높이는 일곱 줄에서 멈춘다.
            scroll
          />
        </div>
      ))}
    </div>
  );
}
