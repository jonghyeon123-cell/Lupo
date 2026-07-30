import Link from "next/link";
import { ArrowUpRight } from "@phosphor-icons/react/dist/ssr";

import { Plate } from "@/app/components/ui";
import { signOutAction } from "@/app/lib/insforge/actions";

/* 왼쪽 기둥. 여기에는 길이 없다. 정체성(브랜드), 사람(계정), 그림만 둔다.
   이동은 오른쪽 진입 그리드가 전담해서 같은 목적지가 두 번 나오지 않게 한다. */
export function DashboardSidebar({
  displayName,
  avatarUrl,
}: {
  displayName: string;
  avatarUrl: string | null;
}) {
  return (
    <aside className="flex flex-col gap-8 border-line lg:h-[100dvh] lg:sticky lg:top-0 lg:border-r lg:px-8 lg:py-10">
      <Link href="/" className="flex w-fit items-center gap-2.5">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/favicon.svg"
          alt=""
          width={44}
          height={44}
          fetchPriority="high"
          className="h-11 w-11"
        />
        <span className="text-base font-semibold tracking-tight text-text-brand">
          Lupo
        </span>
      </Link>

      {/* 그림은 장식이라 좁은 화면에서는 내린다. 세로가 아까운 곳이다. */}
      <Plate
        src="/welcome.svg"
        alt="사용자를 맞이하는 Lupo 마스코트"
        width={1024}
        height={1536}
        sizes="(min-width: 1280px) 26rem, 20rem"
        priority
        className="hidden w-full max-w-[20rem] lg:block xl:max-w-[26rem]"
      />

      <div className="mt-auto flex flex-col gap-5">
        <div className="flex min-w-0 items-center gap-2.5">
          {avatarUrl ? (
            // 구글 아바타는 외부 호스트라 next/image 최적화 대상에서 제외한다.
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={avatarUrl}
              alt=""
              width={32}
              height={32}
              className="h-8 w-8 shrink-0 rounded-full border border-line"
            />
          ) : null}
          <span className="truncate text-sm text-text-brand">{displayName}</span>
        </div>

        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-text-muted">
          <Link
            href="/"
            className="inline-flex items-center gap-1 transition-colors duration-200 hover:text-text-brand"
          >
            소개 페이지
            <ArrowUpRight size={14} weight="bold" />
          </Link>

          <form action={signOutAction}>
            <button
              type="submit"
              className="transition-colors duration-200 hover:text-text-brand"
            >
              로그아웃
            </button>
          </form>
        </div>
      </div>
    </aside>
  );
}
