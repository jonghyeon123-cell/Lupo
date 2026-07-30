import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, WarningCircle } from "@phosphor-icons/react/dist/ssr";

import { signInWithGoogle } from "@/app/lib/insforge/actions";
import { POST_SIGN_IN_PATH } from "@/app/lib/insforge/config";
import { getCurrentUser } from "@/app/lib/insforge/server";
import { GoogleButton } from "./google-button";

export const metadata: Metadata = {
  title: "로그인 - Lupo",
  description: "구글 계정으로 Lupo에 로그인합니다.",
};

const errorMessages: Record<string, string> = {
  oauth_init_failed: "로그인을 시작하지 못했습니다. 잠시 후 다시 시도해 주세요.",
  oauth_failed: "구글 인증이 취소되었거나 완료되지 않았습니다.",
  missing_verifier: "로그인 정보가 만료되었습니다. 처음부터 다시 시도해 주세요.",
  exchange_failed: "로그인을 마치지 못했습니다. 다시 시도해 주세요.",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const user = await getCurrentUser();
  if (user) redirect(POST_SIGN_IN_PATH);

  const { error } = await searchParams;
  const message = error ? (errorMessages[error] ?? errorMessages.oauth_failed) : null;

  return (
    // 컬럼을 나누지 않는다. 로그인 동작은 화면 정중앙, 일러스트는 lg 이상에서만
    // 흐름 밖으로 빼내 오른쪽에 띄운다. 그래야 버튼이 왼쪽 절반의 중앙이 아니라
    // 화면의 중앙에 놓인다.
    <main className="relative flex min-h-[100dvh] flex-col px-5 py-8 sm:px-10 lg:px-16 lg:py-12">
      <Link
        href="/"
        className="inline-flex w-fit items-center gap-2 text-sm text-text-muted transition-colors duration-200 hover:text-text-brand"
      >
        <ArrowLeft size={16} weight="regular" />
        홈으로
      </Link>

      <div className="flex flex-1 flex-col items-center justify-center">
        <div className="flex w-full max-w-[26rem] flex-col items-center">
          {/* SVG 는 next/image 최적화 대상이 아니라 nav 와 같은 방식으로 넣는다.
              표시 크기는 className(h-27 w-27 = 108px)으로 조절한다. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/favicon.svg"
            alt=""
            width={108}
            height={108}
            fetchPriority="high"
            className="lupo-enter mb-8 h-27 w-27"
            style={{ "--enter-index": 0 } as React.CSSProperties}
          />

          {message ? (
            <p
              role="alert"
              className="mb-8 flex items-start gap-2.5 rounded-2xl border border-line-strong bg-surface px-4 py-3.5 text-sm leading-relaxed text-text-strong"
            >
              <WarningCircle
                size={18}
                weight="regular"
                className="mt-0.5 shrink-0 text-text-brand"
              />
              {message}
            </p>
          ) : null}

          <form
            action={signInWithGoogle}
            className="lupo-enter flex w-full justify-center"
            style={{ "--enter-index": 1 } as React.CSSProperties}
          >
            <GoogleButton />
          </form>

          <p className="mt-6 max-w-[34ch] text-center text-sm leading-relaxed text-text-muted">
            로그인하면{" "}
            <Link href="/terms" className="underline underline-offset-4 hover:text-text-brand">
              이용약관
            </Link>
            과{" "}
            <Link href="/privacy" className="underline underline-offset-4 hover:text-text-brand">
              개인정보처리방침
            </Link>
            에 동의하는 것으로 봅니다.
          </p>
        </div>
      </div>

      <p className="text-sm text-text-muted">© 2026 Lupo</p>
    </main>
  );
}
