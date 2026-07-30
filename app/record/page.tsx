import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { getCurrentUser } from "@/app/lib/insforge/server";

export const metadata: Metadata = {
  title: "학습 기록 - Lupo",
};

// 자리만 잡아 둔 페이지. 저장한 문제 목록과 개념 체크리스트는 아직 없다.
export default async function RecordPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  return (
    <main className="mx-auto w-full max-w-[48rem] px-5 py-12">
      <h1 className="text-2xl font-semibold text-text-brand">학습 기록</h1>
      <p className="mt-4 text-text-muted">준비 중입니다.</p>

      <p className="mt-10 text-sm text-text-muted">
        <Link href="/dashboard" className="underline underline-offset-4">
          홈으로
        </Link>
      </p>
    </main>
  );
}
