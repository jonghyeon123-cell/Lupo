import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "@phosphor-icons/react/dist/ssr";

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

  const [conceptRows, learnedRows] = await Promise.all([
    insforge.database
      .from("concepts")
      .select("*")
      .order("language_code")
      .order("sort_order"),
    insforge.database
      .from("user_concepts")
      .select("concept_id")
      .eq("status", "learned"),
  ]);

  const concepts = (conceptRows.data ?? []) as Concept[];
  const learnedIds = (
    (learnedRows.data ?? []) as { concept_id: string }[]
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

      <GenerateForm concepts={concepts} learnedIds={learnedIds} />
    </main>
  );
}
