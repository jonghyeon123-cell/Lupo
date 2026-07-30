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
import { LanguageFilter } from "./language-filter";

export const metadata: Metadata = {
  title: "학습 기록 - Lupo",
};

// 만든 문제 전체 목록과 언어 필터. 개념 체크리스트는 아직 없다.
export default async function RecordPage({
  searchParams,
}: {
  searchParams: Promise<{ lang?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  // 주소창에 아무 값이나 들어올 수 있다. 아는 언어 코드만 통과시키고 나머지는
  // 전체로 떨어뜨린다. 그래야 드롭다운에 표시된 값과 실제 목록이 어긋나지 않는다.
  const { lang } = await searchParams;
  const selected: LanguageFilterValue = isLanguageCode(lang) ? lang : "all";

  return (
    <main className="mx-auto w-full max-w-[56rem] px-5 py-8 lg:px-12 lg:py-12">
      <Link
        href="/dashboard"
        className="inline-flex w-fit items-center gap-2 text-sm text-text-muted transition-colors duration-200 hover:text-text-brand"
      >
        <ArrowLeft size={16} weight="regular" />
        홈으로
      </Link>

      <h1 className="mt-8 text-[1.9rem] font-semibold leading-tight tracking-tight text-text-brand md:text-4xl">
        학습 기록
      </h1>

      <div className="mt-12 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-sm font-semibold text-text-brand">저장한 문제</h2>
          <p className="mt-2 text-sm leading-relaxed text-text-muted">
            만든 문제는 모두 여기 쌓입니다. 눌러서 다시 풀 수 있습니다.
          </p>
        </div>

        <LanguageFilter value={selected} />
      </div>

      {/* limit 을 주지 않아 전체가 나온다. 문제 생성 화면은 같은 컴포넌트를
          limit={5} 로 쓴다. key 를 붙여 언어를 바꿀 때 기다리는 표시가 다시
          뜨게 한다. 안 붙이면 새 목록이 올 때까지 예전 목록이 그대로 남아
          아무 일도 일어나지 않은 것처럼 보인다. */}
      <div className="mt-6">
        <Suspense
          key={selected}
          fallback={
            <p className="text-sm text-text-muted">문제를 불러오는 중입니다.</p>
          }
        >
          <RecentProblems
            languageCode={selected === "all" ? undefined : selected}
            emptyMessage={
              selected === "all"
                ? "아직 만든 문제가 없습니다."
                : `${languageLabel(selected)} 문제가 없습니다.`
            }
          />
        </Suspense>
      </div>

      <h2 className="mt-14 text-sm font-semibold text-text-brand">
        개념 체크리스트
      </h2>
      <p className="mt-2 text-sm leading-relaxed text-text-muted">
        준비 중입니다.
      </p>
    </main>
  );
}
