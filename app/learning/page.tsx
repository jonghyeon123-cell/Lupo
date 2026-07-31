import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "@phosphor-icons/react/dist/ssr";

import {
  createInsforgeServerClient,
  getCurrentUser,
} from "@/app/lib/insforge/server";
import type {
  Concept,
  LanguageCode,
  LearningMessage,
} from "@/app/lib/insforge/types";
import { isLanguageCode } from "@/app/lib/languages";
import { ChatView } from "./chat-view";
import { ConceptSidebar } from "./concept-sidebar";
import { buildCurriculum } from "./curriculum";
import { LanguagePicker } from "./language-picker";
import { OnboardingAsk } from "./onboarding-ask";

export const metadata: Metadata = {
  title: "언어 학습 - Lupo",
};

export default async function LearningPage({
  searchParams,
}: {
  searchParams: Promise<{ lang?: string; concept?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  // 주소창에는 아무 값이나 들어올 수 있다. 아는 언어 코드만 통과시킨다.
  const { lang, concept: conceptParam } = await searchParams;
  const language: LanguageCode = isLanguageCode(lang) ? lang : "python";

  const insforge = await createInsforgeServerClient();

  const [conceptRows, learnedRows, profileRows] = await Promise.all([
    insforge.database
      .from("concepts")
      .select("*")
      .eq("language_code", language)
      .order("sort_order"),
    // 잠금과 진행률은 learned 만 본다. learning(문제만 만들어 본 개념)은 세지
    // 않는다. 언어로 거르지 않는 건 뒤에서 개념 목록과 교집합을 내기 때문이다.
    insforge.database
      .from("user_concepts")
      .select("concept_id")
      .eq("status", "learned"),
    insforge.database.from("users").select("onboarded_languages").limit(1),
  ]);

  const concepts = (conceptRows.data ?? []) as Concept[];
  const learnedIds = new Set(
    ((learnedRows.data ?? []) as { concept_id: string }[]).map(
      (row) => row.concept_id,
    ),
  );
  const onboarded =
    (profileRows.data as { onboarded_languages: string[] }[] | null)?.[0]
      ?.onboarded_languages ?? [];

  const { items, currentId, done, total, openableIds } = buildCurriculum(
    concepts,
    learnedIds,
  );

  // 주소의 concept 을 그대로 믿지 않는다. 잠긴 개념이나 없는 id 는 지금 배울
  // 차례로 떨어뜨린다. openableIds 는 이 사용자의 learned 로 만든 것이라
  // 남의 개념을 밀어 넣어 볼 수 없다.
  const selectedId =
    conceptParam && openableIds.has(conceptParam) ? conceptParam : currentId;

  // 고른 개념의 대화만 읽는다. 44개를 미리 다 읽으면 대부분 안 쓰고 버린다.
  // RLS 가 본인 행만 돌려주므로 user_id 조건을 따로 걸지 않는다.
  const { data: messageRows } = selectedId
    ? await insforge.database
        .from("learning_messages")
        .select("*")
        .eq("concept_id", selectedId)
        .order("created_at")
    : { data: [] };

  const selected = items.find((item) => item.concept.id === selectedId)?.concept;

  return (
    // 넓은 화면에서는 화면 높이에 맞춰 고정한다. 스크롤은 각 칸 안에서만 일어난다.
    // 좁은 화면에서는 lg: 규칙이 꺼져 사이드바가 위로 쌓인다. 서랍으로 바꾸는
    // 것은 6단계에서 한다.
    <main className="mx-auto flex w-full max-w-[80rem] flex-col px-5 py-8 lg:h-[100dvh] lg:max-w-none lg:overflow-hidden lg:px-10 lg:py-6">
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-4">
        <Link
          href="/dashboard"
          className="inline-flex w-fit items-center gap-2 text-sm text-text-muted transition-colors duration-200 hover:text-text-brand"
        >
          <ArrowLeft size={16} weight="regular" />
          홈으로
        </Link>

        <LanguagePicker value={language} />
      </div>

      <h1 className="mt-6 shrink-0 text-2xl font-semibold text-text-brand">
        언어 학습
      </h1>

      {!onboarded.includes(language) ? (
        <div className="mt-8 lg:min-h-0 lg:flex-1 lg:overflow-y-auto">
          <OnboardingAsk language={language} concepts={concepts} />
        </div>
      ) : (
        <div className="mt-6 grid gap-8 lg:min-h-0 lg:flex-1 lg:grid-cols-[15rem_1fr] lg:gap-10">
          <div className="lg:min-h-0 lg:overflow-y-auto lg:pr-1">
            <ConceptSidebar
              items={items}
              done={done}
              total={total}
              language={language}
              selectedId={selectedId}
            />
          </div>

          <div className="lg:min-h-0">
            {selected ? (
              // key 로 개념이 바뀔 때 대화창을 새로 만든다. 안 그러면 앞 개념에서
              // 주고받던 말풍선과 입력 중이던 글이 그대로 남아 섞인다.
              <ChatView
                key={selected.id}
                concept={selected}
                messages={(messageRows ?? []) as LearningMessage[]}
                alreadyLearned={learnedIds.has(selected.id)}
              />
            ) : (
              <p className="max-w-[52ch] leading-relaxed text-text-muted">
                이 언어의 개념을 모두 끝냈습니다. 왼쪽에서 개념을 눌러 복습할 수
                있습니다.
              </p>
            )}
          </div>
        </div>
      )}
    </main>
  );
}
