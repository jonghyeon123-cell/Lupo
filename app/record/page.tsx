import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "@phosphor-icons/react/dist/ssr";

import { RecentProblems } from "@/app/components/recent-problems";
import { getCurrentUser } from "@/app/lib/insforge/server";
import {
  isLanguageCode,
  languageLabel,
  type LanguageFilter as LanguageFilterValue,
} from "@/app/lib/languages";
import { ConceptChecklist } from "./concept-checklist";
import { LanguageFilter } from "./language-filter";

export const metadata: Metadata = {
  title: "학습 기록 - Lupo",
};

// 만든 문제 목록과 개념 체크리스트. 언어 필터 하나가 둘 다 움직인다.
export default async function RecordPage({
  searchParams,
}: {
  searchParams: Promise<{ lang?: string; problems?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  // 주소창에 아무 값이나 들어올 수 있다. 아는 언어 코드만 통과시키고 나머지는
  // 전체로 떨어뜨린다. 그래야 드롭다운에 표시된 값과 실제 목록이 어긋나지 않는다.
  const { lang, problems } = await searchParams;
  const selected: LanguageFilterValue = isLanguageCode(lang) ? lang : "all";

  // 문제 목록을 펼쳤는가. 상태로 들지 않고 주소에 담는다 — 새로 고쳐도, 뒤로
  // 가도, 링크를 넘겨도 같은 화면이 나온다. 언어 필터와 같은 방식이다.
  // 체크리스트에는 이런 값이 없다. 거기는 각 칸이 자기 안에서 스크롤한다.
  const showProblems = problems === "all";
  const langQuery = selected === "all" ? "" : `lang=${selected}&`;

  return (
    <main className="mx-auto w-full max-w-[56rem] px-5 py-8 lg:px-12 lg:py-12">
      <Link
        href="/dashboard"
        className="inline-flex w-fit items-center gap-2 text-sm text-text-muted transition-colors duration-200 hover:text-text-brand"
      >
        <ArrowLeft size={16} weight="regular" />
        홈으로
      </Link>

      {/* 필터는 아래 두 구역을 함께 거른다. 한쪽 옆에 붙여 두면 그 구역만
          거르는 것처럼 보인다. */}
      <div className="mt-8 flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-[1.9rem] font-semibold leading-tight tracking-tight text-text-brand md:text-4xl">
          학습 기록
        </h1>

        <LanguageFilter value={selected} keep={showProblems ? "problems=all" : ""} />
      </div>

      <h2 className="mt-12 text-sm font-semibold text-text-brand">
        저장한 문제
      </h2>
      <p className="mt-2 text-sm leading-relaxed text-text-muted">
        만든 문제는 모두 여기 쌓입니다. 눌러서 다시 풀 수 있습니다.
      </p>

      {/* key 를 붙여 언어를 바꿀 때 기다리는 표시가 다시 뜨게 한다. 안 붙이면
          새 목록이 올 때까지 예전 목록이 그대로 남아 아무 일도 일어나지 않은
          것처럼 보인다. 아래 체크리스트와 Suspense 를 나눠 둬 둘 중 느린 쪽이
          빠른 쪽까지 붙잡지 않는다. */}
      <div className="mt-6">
        <Suspense
          key={`${selected}-${showProblems}`}
          fallback={
            <p className="text-sm text-text-muted">문제를 불러오는 중입니다.</p>
          }
        >
          {/* 기본은 다섯 개. 펼치면 limit 을 빼 전부 읽는다. 아래 체크리스트가
              화면 밖으로 밀리지 않는 건 이 다섯 개 덕분이다. */}
          <RecentProblems
            limit={showProblems ? undefined : 5}
            languageCode={selected === "all" ? undefined : selected}
            emptyMessage={
              selected === "all"
                ? "아직 만든 문제가 없습니다."
                : `${languageLabel(selected)} 문제가 없습니다.`
            }
            moreHref={
              showProblems ? undefined : `/record?${langQuery}problems=all`
            }
          />
        </Suspense>
      </div>

      <h2 className="mt-14 text-sm font-semibold text-text-brand">
        개념 체크리스트
      </h2>
      <p className="mt-2 text-sm leading-relaxed text-text-muted">
        끝낸 개념은 채워집니다. 언어마다 내려서 나머지를 볼 수 있고, 눌러서
        학습을 이어가거나 복습할 수 있습니다.
      </p>

      <div className="mt-6">
        <Suspense
          key={selected}
          fallback={
            <p className="text-sm text-text-muted">개념을 불러오는 중입니다.</p>
          }
        >
          <ConceptChecklist
            languageCode={selected === "all" ? undefined : selected}
          />
        </Suspense>
      </div>
    </main>
  );
}
