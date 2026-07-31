import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "@phosphor-icons/react/dist/ssr";

import { RecentProblems } from "@/app/components/recent-problems";
import { createInsforgeServerClient, getCurrentUser } from "@/app/lib/insforge/server";
import type { Concept } from "@/app/lib/insforge/types";
import { GenerateForm } from "./generate-form";

export const metadata: Metadata = {
  title: "문제 생성 - Lupo",
};

export default async function GeneratePage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const insforge = await createInsforgeServerClient();

  const [conceptRows, checkedRows] = await Promise.all([
    insforge.database
      .from("concepts")
      .select("*")
      .order("language_code")
      .order("sort_order"),
    // learned 만 읽으면 방금 체크해 문제를 만든 개념이 다음에 열 때 풀려 있다.
    // 문제 생성은 learning 까지만 올리므로(actions.ts) 둘 다 읽어야 체크가 남는다.
    insforge.database
      .from("user_concepts")
      .select("concept_id")
      .in("status", ["learning", "learned"]),
  ]);

  const concepts = (conceptRows.data ?? []) as Concept[];
  const checkedIds = (
    (checkedRows.data ?? []) as { concept_id: string }[]
  ).map((row) => row.concept_id);

  return (
    <main className="mx-auto w-full max-w-[80rem] px-5 py-8 lg:px-12 lg:py-12">
      <Link
        href="/dashboard"
        className="inline-flex w-fit items-center gap-2 text-sm text-text-muted transition-colors duration-200 hover:text-text-brand"
      >
        <ArrowLeft size={16} weight="regular" />
        홈으로
      </Link>

      <h1 className="mt-8 mb-10 text-[1.9rem] font-semibold leading-tight tracking-tight text-text-brand md:text-4xl">
        문제 생성
      </h1>

      {/* 목록은 서버에서 읽는다. 클라이언트 컴포넌트인 GenerateForm 이 서버
          컴포넌트를 직접 들여올 수는 없으니 자리만 넘긴다. Suspense 로 감싸
          목록 조회가 끝나기 전에 설정 칸부터 보이게 한다. */}
      <GenerateForm
        concepts={concepts}
        checkedIds={checkedIds}
        recent={
          <Suspense
            fallback={
              <p className="text-sm text-text-muted">
                최근에 만든 문제를 불러오는 중입니다.
              </p>
            }
          >
            <RecentProblems limit={5} />
          </Suspense>
        }
      />
    </main>
  );
}
