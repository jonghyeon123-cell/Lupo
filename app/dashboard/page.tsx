import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import {
  ArrowRight,
  BookOpen,
  ChartLineUp,
  Sparkle,
  TreeStructure,
} from "@phosphor-icons/react/dist/ssr";

import { getCurrentUser } from "@/app/lib/insforge/server";
import { DashboardSidebar } from "./sidebar";

export const metadata: Metadata = {
  title: "홈 - Lupo",
};

export default async function DashboardPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const displayName = user.profile?.name ?? user.email;
  const avatarUrl =
    typeof user.profile?.avatar_url === "string" ? user.profile.avatar_url : null;

  return (
    /* 좌우 두 기둥. 껍데기에는 max-width 를 두지 않는다. 폭을 가두면 사이드바가
       화면 왼쪽 끝에서 떨어져 테두리만 허공에 뜬다. 폭 제한은 본문이 맡는다.
       lg 미만에서는 사이드바가 위로 올라가 한 줄로 눕는다. */
    <div className="grid w-full gap-10 px-5 py-8 lg:grid-cols-[24rem_1fr] lg:gap-0 lg:px-0 lg:py-0 xl:grid-cols-[30rem_1fr]">
      <DashboardSidebar displayName={displayName} avatarUrl={avatarUrl} />

      <main className="w-full max-w-[72rem] lg:px-12 lg:py-16 xl:px-16">
        <header
          className="lupo-enter"
          style={{ "--enter-index": 0 } as React.CSSProperties}
        >
          <h1 className="text-[1.9rem] font-semibold leading-tight tracking-tight text-text-brand md:text-4xl">
            오늘은 무엇부터 할까요?
          </h1>
        </header>

        {/* 4 개 항목 -> 4 개 셀. 큰 셀이 3 행을 채우고 오른쪽에 작은 셀 3 개가
            쌓인다. 빈 칸이 생기지 않게 행 수와 span 을 함께 맞춘다. */}
        <div className="mt-10 grid gap-4 md:grid-cols-2 md:grid-rows-3">
          <Link
            href="/generate"
            style={{ "--enter-index": 1 } as React.CSSProperties}
            className="lupo-enter group flex flex-col justify-between gap-10 rounded-2xl border border-line bg-surface-invert p-7 transition-[transform,filter] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] hover:brightness-110 active:translate-y-px md:row-span-3 md:p-9"
          >
            <Sparkle size={28} weight="regular" className="text-accent" />

            <div>
              <h2 className="text-xl font-semibold text-text-on-invert md:text-2xl">
                문제 생성
              </h2>
              <p className="mt-3 max-w-[34ch] leading-relaxed text-text-on-invert-muted">
                이미 익힌 개념만 사용해 새 문제를 만듭니다. 배우지 않은 문법은
                나오지 않습니다.
              </p>

              <span className="mt-6 inline-flex items-center gap-2 text-sm text-text-on-invert">
                시작하기
                <ArrowRight
                  size={16}
                  weight="bold"
                  className="transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-x-1"
                />
              </span>
            </div>
          </Link>

          <Link
            href="/analyze"
            style={{ "--enter-index": 2 } as React.CSSProperties}
            className="lupo-enter group rounded-2xl border border-line p-7 transition-colors duration-300 hover:border-accent"
          >
            <TreeStructure size={24} weight="regular" className="text-text-brand" />
            <h2 className="mt-5 text-lg font-semibold text-text-brand">
              문제 분석
            </h2>
            <p className="mt-2 max-w-[38ch] text-sm leading-relaxed text-text-muted">
              문제와 코드를 읽고 풀이에 필요한 개념과 라이브러리를 찾아냅니다.
            </p>
          </Link>

          <Link
            href="/record"
            style={{ "--enter-index": 3 } as React.CSSProperties}
            className="lupo-enter group rounded-2xl border border-line p-7 transition-colors duration-300 hover:border-accent"
          >
            <ChartLineUp size={24} weight="regular" className="text-text-brand" />
            <h2 className="mt-5 text-lg font-semibold text-text-brand">
              학습 기록
            </h2>
            <p className="mt-2 max-w-[38ch] text-sm leading-relaxed text-text-muted">
              저장한 문제와 개념 체크리스트를 확인하고 다시 풀 문제를 고릅니다.
            </p>
          </Link>

          <Link
            href="/learning"
            style={{ "--enter-index": 4 } as React.CSSProperties}
            className="lupo-enter group rounded-2xl border border-line p-7 transition-colors duration-300 hover:border-accent"
          >
            <BookOpen size={24} weight="regular" className="text-text-brand" />
            <h2 className="mt-5 text-lg font-semibold text-text-brand">
              언어 학습
            </h2>
            <p className="mt-2 max-w-[38ch] text-sm leading-relaxed text-text-muted">
              학습할 언어를 고르고 개념을 익힙니다.
            </p>
          </Link>
        </div>
      </main>
    </div>
  );
}
