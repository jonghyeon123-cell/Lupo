"use client";

import { GoogleLogo } from "@phosphor-icons/react/dist/ssr";
import { useFormStatus } from "react-dom";

// 서버 액션 폼 안에서만 쓴다. 제출 중에는 중복 클릭을 막는다.
export function GoogleButton() {
  const { pending } = useFormStatus();

  return (
    <button
      type="submit"
      disabled={pending}
      className="inline-flex w-full items-center justify-center gap-2.5 whitespace-nowrap rounded-full border border-transparent bg-cta px-6 py-3.5 text-[0.95rem] font-medium text-cta-fg transition-[filter,transform] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] hover:brightness-110 active:translate-y-px disabled:cursor-not-allowed disabled:opacity-70 sm:w-auto sm:min-w-[18rem]"
    >
      <GoogleLogo size={20} weight="bold" />
      {pending ? "구글로 이동 중" : "Google로 계속하기"}
    </button>
  );
}
