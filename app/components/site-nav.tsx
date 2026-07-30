import Link from "next/link";

import { signOutAction } from "@/app/lib/insforge/actions";
import { POST_SIGN_IN_PATH } from "@/app/lib/insforge/config";
import { getCurrentUser } from "@/app/lib/insforge/server";
import { Cta } from "./ui";

const links = [
  { href: "#features", label: "기능" },
  { href: "#how", label: "학습 방식" },
  { href: "#record", label: "학습 기록" },
];

export async function SiteNav() {
  const user = await getCurrentUser();
  const displayName = user?.profile?.name ?? user?.email ?? null;
  const avatarUrl =
    typeof user?.profile?.avatar_url === "string"
      ? user.profile.avatar_url
      : null;

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-surface/85 backdrop-blur-md">
      <nav className="mx-auto flex h-[68px] max-w-[1400px] items-center gap-8 px-5 lg:px-10">
        <Link href="/" className="flex shrink-0 items-center gap-2.5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/favicon.svg"
            alt=""
            width={32}
            height={32}
            fetchPriority="high"
            className="h-14 w-14"
          />
          <span className="text-lg font-semibold tracking-tight text-text-brand">
            Lupo
          </span>
        </Link>

        <ul className="ml-auto hidden items-center gap-7 md:flex">
          {links.map((link) => (
            <li key={link.href}>
              <Link
                href={link.href}
                className="text-sm text-text-muted transition-colors duration-200 hover:text-text-brand"
              >
                {link.label}
              </Link>
            </li>
          ))}
        </ul>

        {/* 오른쪽 묶음. ml-auto 는 여기 하나만 두어야 간격이 흩어지지 않는다.
            md 이상에서는 위 링크 목록이 ml-auto 를 맡는다. */}
        <div className="ml-auto flex items-center gap-3 md:ml-8">
          {/* 로그인 상태면 계정과 로그아웃, 아니면 로그인 진입점. */}
          {user ? (
            <div className="flex min-w-0 items-center gap-3">
              {/* min-w-0 이 있어야 좁은 폭에서 이름이 줄어들며 말줄임 처리된다. */}
              <span className="flex min-w-0 items-center gap-2">
                {avatarUrl ? (
                  // 구글 아바타는 외부 호스트라 next/image 최적화 대상에서 제외한다.
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={avatarUrl}
                    alt=""
                    width={28}
                    height={28}
                    className="h-7 w-7 rounded-full border border-line"
                  />
                ) : null}
                <span className="hidden max-w-[12rem] truncate text-sm text-text-brand sm:block">
                  {displayName}
                </span>
              </span>

              <form action={signOutAction}>
                <button
                  type="submit"
                  className="whitespace-nowrap rounded-full border border-line-strong px-4 py-2 text-sm text-text-brand transition-colors duration-200 hover:border-accent hover:bg-surface-tint"
                >
                  로그아웃
                </button>
              </form>

              {/* 로그인 상태에서는 같은 버튼이 기능 허브로 향한다. */}
              <Cta href={POST_SIGN_IN_PATH} className="px-5 py-2.5 text-sm">
                시작하기
              </Cta>
            </div>
          ) : (
            <Cta href="/login" className="px-5 py-2.5 text-sm">
              시작하기
            </Cta>
          )}
        </div>
      </nav>
    </header>
  );
}
