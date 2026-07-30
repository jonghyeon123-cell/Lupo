import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { LanguageSelect } from "@/app/components/language-select";
import { getCurrentUser } from "@/app/lib/insforge/server";

export const metadata: Metadata = {
  title: "문제 분석 - Lupo",
};

// 자리만 잡아 둔 페이지. 코드 입력과 개념 추출 결과는 아직 없다.
export default async function AnalyzePage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  return (
    <main className="mx-auto w-full max-w-[48rem] px-5 py-12">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold text-text-brand">문제 분석</h1>
        <LanguageSelect />
      </div>

      <p className="mt-4 text-text-muted">준비 중입니다.</p>

      <p className="mt-10 text-sm text-text-muted">
        <Link href="/dashboard" className="underline underline-offset-4">
          홈으로
        </Link>
      </p>
    </main>
  );
}
