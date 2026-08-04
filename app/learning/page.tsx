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
    // 좁은 화면에서는 lg: 규칙이 꺼져 페이지 전체가 스크롤되고, 사이드바는 아래의
    // details 로 접힌다.
    <main className="mx-auto flex w-full max-w-[80rem] flex-col px-5 py-8 lg:h-[100dvh] lg:max-w-none lg:overflow-hidden lg:px-10 lg:py-6">
      {/* 홈으로 · 제목 · 언어를 한 줄에 둔다. 줄을 나누면 그만큼 대화가 아래로
          밀리는데, 이 화면은 높이가 100dvh 로 묶여 있어 밀린 만큼 대화가 짧아진다.
          제목 한 줄이 대화 두 줄 값이다. 좁은 화면에서는 flex-wrap 이 알아서
          접고, 거기서는 높이가 묶여 있지 않아 손해도 없다. */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div className="flex items-center gap-4">
          <Link
            href="/dashboard"
            className="inline-flex w-fit items-center gap-2 text-sm text-text-muted transition-colors duration-200 hover:text-text-brand"
          >
            <ArrowLeft size={16} weight="regular" />
            홈으로
          </Link>

          <h1 className="text-2xl font-semibold text-text-brand">언어 학습</h1>
        </div>

        <LanguagePicker value={language} />
      </div>

      {!onboarded.includes(language) ? (
        <div className="mt-8 lg:min-h-0 lg:flex-1 lg:overflow-y-auto">
          <OnboardingAsk language={language} concepts={concepts} />
        </div>
      ) : (
        <div className="mt-6 grid gap-8 lg:mt-4 lg:min-h-0 lg:flex-1 lg:grid-cols-[15rem_1fr] lg:gap-10">
          {/* 좁은 화면에서는 접어 둔다. 개념이 스무 개가 넘어 펴 두면 대화가
              화면 두 번 아래로 밀린다.
              접고 펴는 상태는 브라우저가 들고 있어 React 상태가 없다. summary 의
              aria-expanded 도 브라우저가 준다 — 손으로 달면 오히려 어긋난다.
              lg: 에서는 display:none 이라 격자에서 빠지므로, 넓은 화면 배치는
              아래 칸과 대화 칸 둘만 남아 그대로다.
              ponytail: 서랍(고정 위치 + 덮개 + 포커스 가두기 + Escape)을 만들지
              않았다. details 는 그 넷을 브라우저가 한다. 대화 중에도 목록을 계속
              띄워 둬야 한다는 요구가 생기면 그때 서랍으로 올린다. */}
          {total > 0 ? (
            <details className="lg:hidden">
              <summary className="cursor-pointer rounded-2xl px-4 py-3 text-sm font-semibold text-text-brand transition-colors duration-200 hover:bg-surface-tint">
                개념 목록 · {done} / {total}
              </summary>
              <div className="px-1 pt-5">
                <ConceptSidebar
                  items={items}
                  done={done}
                  total={total}
                  language={language}
                  selectedId={selectedId}
                />
              </div>
            </details>
          ) : null}

          {/* 넓은 화면 몫. 개념이 0개여도 이 칸은 남겨 둔다 — 빼면 격자에 자식이
              하나만 남아 대화가 15rem 칸으로 들어간다. */}
          <div className="hidden lg:block lg:min-h-0 lg:overflow-y-auto lg:pr-1">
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
            ) : total === 0 ? (
              // 개념이 하나도 없는 언어. "모두 끝냈다"고 하면 거짓말이 된다.
              <p className="max-w-[52ch] leading-relaxed text-text-muted">
                이 언어는 아직 학습할 개념이 준비되지 않았습니다.
              </p>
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
