import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "@phosphor-icons/react/dist/ssr";

import { getCurrentUser } from "@/app/lib/insforge/server";
import { LanguagePicker } from "./language-picker";

export const metadata: Metadata = {
  title: "언어 학습 - Lupo",
};

// 자리만 잡아 둔 페이지. 언어 선택만 동작하고 학습 화면은 아직 없다.
export default async function LearningPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  return (
    <main className="mx-auto w-full max-w-[48rem] px-5 py-12">
      <Link
        href="/dashboard"
        className="inline-flex w-fit items-center gap-2 text-sm text-text-muted transition-colors duration-200 hover:text-text-brand"
      >
        <ArrowLeft size={16} weight="regular" />
        홈으로
      </Link>

      <h1 className="mt-8 text-2xl font-semibold text-text-brand">언어 학습</h1>

      <h2 className="mt-8 text-sm font-semibold text-text-brand">
        학습할 언어
      </h2>
      <div className="mt-3">
        <LanguagePicker />
      </div>
    </main>
  );
}
